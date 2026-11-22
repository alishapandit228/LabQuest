"""Unprivileged container supervisor. The outer worker also enforces a hard deadline."""

import json
import os
from pathlib import Path
import resource
import signal
import subprocess
import time

LIMIT = 65536


def limits():
    os.setsid()
    resource.setrlimit(resource.RLIMIT_CPU, (3, 4))
    resource.setrlimit(resource.RLIMIT_FSIZE, (LIMIT, LIMIT))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))


def execute(command, stdin, timeout):
    started = time.monotonic()
    with open("/work/stdout", "wb") as out, open("/work/stderr", "wb") as err:
        process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=out,
            stderr=err,
            preexec_fn=limits,
            env={
                "PATH": "/usr/local/bin:/usr/bin:/bin",
                "HOME": "/work",
                "LANG": "C.UTF-8",
            },
        )
        try:
            process.communicate(stdin.encode(), timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            return {
                "status": "time_limit",
                "stdout": "",
                "stderr": "Execution time limit exceeded",
                "milliseconds": int((time.monotonic() - started) * 1000),
            }
    stdout = Path("/work/stdout").read_bytes()[:LIMIT].decode(errors="replace")
    stderr = Path("/work/stderr").read_bytes()[:LIMIT].decode(errors="replace")
    status = "ok" if process.returncode == 0 else "runtime_error"
    if process.returncode in [-signal.SIGXCPU, -signal.SIGKILL]:
        status = "resource_limit"
        try:
            events = dict(
                line.split()
                for line in Path("/sys/fs/cgroup/memory.events")
                .read_text()
                .splitlines()
            )
            if int(events.get("oom_kill", "0")) > 0:
                status = "memory_limit"
        except (OSError, ValueError):
            pass
    if (
        process.returncode == -signal.SIGXFSZ
        or len(stdout.encode()) >= LIMIT
        or len(stderr.encode()) >= LIMIT
    ):
        status = "output_limit"
    return {
        "status": status,
        "stdout": stdout,
        "stderr": stderr,
        "milliseconds": int((time.monotonic() - started) * 1000),
    }


def enforced_limits():
    try:
        memory = Path("/sys/fs/cgroup/memory.max").read_text().strip()
        pids = Path("/sys/fs/cgroup/pids.max").read_text().strip()
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
        return (
            memory != "max"
            and int(memory) <= 512 * 1024 * 1024
            and pids != "max"
            and int(pids) <= 64
            and quota != "max"
            and int(quota) / int(period) <= 1
        )
    except (OSError, ValueError):
        return False


def main():
    if not enforced_limits():
        print(
            json.dumps(
                {
                    "status": "sandbox_error",
                    "stdout": "",
                    "stderr": "Container resource enforcement unavailable",
                }
            )
        )
        return
    data = json.loads(input())
    language = data["language"]
    source = data["code"]
    stdin = data.get("stdin", "")
    specs = {
        "C": ("main.c", ["gcc", "main.c", "-O0", "-o", "main"], ["./main"]),
        "C++": ("main.cpp", ["g++", "main.cpp", "-O0", "-o", "main"], ["./main"]),
        "Java": (
            "Main.java",
            ["javac", "-J-Xmx192m", "-J-XX:ActiveProcessorCount=1", "Main.java"],
            [
                "java",
                "-Xmx128m",
                "-XX:ActiveProcessorCount=1",
                "-XX:CompressedClassSpaceSize=32m",
                "-XX:ReservedCodeCacheSize=32m",
                "Main",
            ],
        ),
        "Python": ("main.py", None, ["python", "-I", "main.py"]),
    }
    filename, compile_command, run_command = specs[language]
    Path(filename).write_text(source)
    if compile_command:
        compiled = execute(compile_command, "", 15)
        if compiled["status"] != "ok":
            compiled["status"] = "compile_error"
            print(json.dumps(compiled))
            return
    print(json.dumps(execute(run_command, stdin, 4)))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError) as error:
        print(
            json.dumps(
                {
                    "status": "runner_error",
                    "stdout": "",
                    "stderr": "Sandbox could not complete the request",
                }
            )
        )
