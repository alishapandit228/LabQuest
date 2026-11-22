import json
import os
import selectors
import subprocess
import time
import tempfile
from uuid import uuid4


def runtime_support(settings):
    try:
        result = subprocess.run(
            [
                "docker",
                "--host",
                getattr(settings,"docker_host","unix:///var/run/docker.sock"),
                "info",
                "--format",
                "{{json .}}",
            ],
            capture_output=True,
            timeout=5,
            check=True,
        )
        info = json.loads(result.stdout)
        return (
            all(
                info.get(key) is True
                for key in ["MemoryLimit", "CpuCfsQuota", "PidsLimit"]
            )
            and info.get("OSType") == "linux"
        )
    except (OSError, ValueError, subprocess.SubprocessError):
        return False


def execute_code(settings, language, code, stdin):
    """Only worker calls this adapter. No host-code execution fallback exists."""
    if not runtime_support(settings):
        return {
            "status": "sandbox_error",
            "stdout": "",
            "stderr": "Execution disabled: this Docker daemon cannot enforce required CPU, memory and process limits.",
        }
    name = "labquest-run-" + uuid4().hex
    base = ["docker", "--host", settings.docker_host]
    command = base + [
        "run",
        "--name",
        name,
        "--interactive",
        "--network",
        "none",
        "--read-only",
        "--user",
        "1000:1000",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        "--pids-limit",
        "64",
        "--memory",
        "512m",
        "--memory-swap",
        "512m",
        "--cpus",
        "1",
        "--ulimit",
        "nofile=64:64",
        "--ulimit",
        "core=0:0",
        "--tmpfs",
        "/work:rw,exec,nosuid,nodev,size=32m,uid=1000,gid=1000,mode=700",
        "--env",
        "HTTP_PROXY=",
        "--env",
        "HTTPS_PROXY=",
        "--env",
        "http_proxy=",
        "--env",
        "https_proxy=",
        "--env",
        "ALL_PROXY=",
        "--env",
        "all_proxy=",
        "--env",
        "NO_PROXY=",
        "--env",
        "no_proxy=",
        "--workdir",
        "/work",
        settings.sandbox_image,
    ]
    process = None
    payload_file = None
    try:
        payload_file = tempfile.TemporaryFile()
        payload_file.write(
            (
                json.dumps({"language": language, "code": code, "stdin": stdin}) + "\n"
            ).encode()
        )
        payload_file.seek(0)
        process = subprocess.Popen(
            command, stdin=payload_file, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        selector = selectors.DefaultSelector()
        for pipe in [process.stdout, process.stderr]:
            os.set_blocking(pipe.fileno(), False)
            selector.register(pipe, selectors.EVENT_READ)
        output = {process.stdout: bytearray(), process.stderr: bytearray()}
        deadline = time.monotonic() + 25
        with selector:
            while selector.get_map():
                if time.monotonic() > deadline:
                    return {
                        "status": "time_limit",
                        "stdout": "",
                        "stderr": "Sandbox time limit exceeded",
                    }
                for key, _ in selector.select(timeout=0.1):
                    chunk = os.read(key.fileobj.fileno(), 16384)
                    if not chunk:
                        selector.unregister(key.fileobj)
                    else:
                        output[key.fileobj].extend(chunk)
                        if sum(map(len, output.values())) > 300000:
                            return {
                                "status": "output_limit",
                                "stdout": "",
                                "stderr": "Output limit exceeded",
                            }
            process.wait(timeout=2)
        if process.returncode == 137:
            return {
                "status": "memory_limit",
                "stdout": "",
                "stderr": "Sandbox memory limit exceeded",
            }
        if process.returncode:
            return {
                "status": "sandbox_error",
                "stdout": "",
                "stderr": "Execution service failed; contact the administrator",
            }
        result = json.loads(output[process.stdout])
        return {
            key: result.get(key, "")
            for key in ["status", "stdout", "stderr", "milliseconds"]
        }
    except (OSError, ValueError, subprocess.SubprocessError):
        return {
            "status": "sandbox_error",
            "stdout": "",
            "stderr": "Execution service unavailable",
        }
    finally:
        if payload_file:
            payload_file.close()
        if process and process.poll() is None:
            process.kill()
            process.wait()
        if process:
            for pipe in [process.stdout, process.stderr]:
                pipe.close()
        try:
            subprocess.run(
                base + ["rm", "-f", name],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=5,
                check=False,
            )
        except (OSError, subprocess.SubprocessError):
            pass
