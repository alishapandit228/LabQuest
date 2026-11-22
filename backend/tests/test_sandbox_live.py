import os
from types import SimpleNamespace
import pytest
from app.services.sandbox import execute_code, runtime_support

pytestmark = pytest.mark.skipif(
    os.getenv("LABQUEST_SANDBOX_TESTS") != "1",
    reason="Requires a built sandbox image and an isolated Docker daemon",
)
settings = SimpleNamespace(
    docker_host=os.getenv("DOCKER_HOST", "unix:///var/run/docker.sock"),
    sandbox_image="labquest-sandbox:local",
)


@pytest.mark.parametrize(
    "language,code",
    [
        (
            "C",
            '#include <stdio.h>\nint main(){int a,b;scanf("%d%d",&a,&b);printf("%d",a+b);}',
        ),
        (
            "C++",
            "#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}",
        ),
        (
            "Java",
            "import java.util.*; public class Main{public static void main(String[]a){Scanner s=new Scanner(System.in);System.out.print(s.nextInt()+s.nextInt());}}",
        ),
        ("Python", "print(sum(map(int,input().split())))"),
    ],
)
def test_languages(language, code):
    result = execute_code(settings, language, code, "2 3")
    assert result["status"] == "ok", result
    assert result["stdout"].strip() == "5"


def test_time_and_output_limits():
    assert execute_code(settings, "Python", "while True: pass", "")["status"] in [
        "time_limit",
        "resource_limit",
    ]
    assert (
        execute_code(settings, "Python", 'while True: print("x"*10000)', "")["status"]
        == "output_limit"
    )


def test_network_filesystem_and_identity():
    code = """import os,socket
assert os.getuid()!=0
assert not os.path.exists('/var/run/docker.sock')
assert 'DATABASE_URL' not in os.environ
try:
 open('/host-write-test','w')
 raise Exception('writable root')
except OSError: pass
s=socket.socket();s.settimeout(1)
try:
 s.connect(('1.1.1.1',80))
 raise Exception('outbound network available')
except OSError: pass
print('isolated')
"""
    result = execute_code(settings, "Python", code, "")
    assert result["status"] == "ok" and result["stdout"].strip() == "isolated", result


def test_compile_failure():
    assert (
        execute_code(settings, "C", "invalid C code", "")["status"] == "compile_error"
    )


@pytest.fixture(autouse=True)
def require_enforcement():
    if not runtime_support(settings):
        if os.getenv("LABQUEST_REQUIRE_SANDBOX") == "1":
            pytest.fail(
                "Docker resource enforcement is required for this acceptance run"
            )
        pytest.skip(
            "Docker CPU/memory/PID enforcement unavailable; execution fails closed"
        )


def test_memory_limit():
    result = execute_code(
        settings, "Python", "values=[bytearray(8*1024*1024) for _ in range(128)]", ""
    )
    assert result["status"] in ["memory_limit", "resource_limit"], result
