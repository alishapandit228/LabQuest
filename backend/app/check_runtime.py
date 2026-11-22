from app.core.config import get_settings
from app.services.sandbox import runtime_support

if __name__=='__main__':
    if not runtime_support(get_settings()):
        raise SystemExit('Execution unavailable: Linux Docker with delegated CPU, memory and PID cgroup controls is required. No execution bypass is supported.')
    print('Docker execution resource controls available. Run the live sandbox suite before deployment.')
