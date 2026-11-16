"""Read-only local API diagnostics; never print credentials or response bodies."""
import argparse
import getpass
import json
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Do not forward credentials through a server redirect.


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', default='http://127.0.0.1:8000')
    args = parser.parse_args()
    parsed = urlsplit(args.base_url)
    if (parsed.scheme not in ('http', 'https') or parsed.hostname not in ('localhost', '127.0.0.1', '::1')
            or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('', '/')):
        parser.error('Use a loopback API origin, for example http://127.0.0.1:8000')
    base = args.base_url.rstrip('/') + '/api/v1'
    opener = build_opener(ProxyHandler({}), NoRedirect())

    def request(path, token=None, body=None):
        headers = {'Accept': 'application/json'}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        if body is not None:
            headers['Content-Type'] = 'application/json'
        req = Request(base + path, headers=headers,
                      data=None if body is None else json.dumps(body).encode())
        try:
            with opener.open(req, timeout=10) as response:
                status = response.status
                data = json.loads(response.read(20_000_000))
        except HTTPError as error:
            status, data = error.code, None
            error.close()
        print(f'{req.get_method()} {path}: HTTP {status}')
        return status, data

    email = input('Student email (not included in report): ').strip()
    password = getpass.getpass('Student password (hidden): ')
    status, result = request('/auth/login', body={'email': email, 'password': password})
    password = None
    if status != 200:
        print('Login failed. Verify the account and credentials locally.')
        return 1
    token = result['access_token']
    print(f"Fresh login token received; lifetime {result['expires_in']} seconds. Token omitted.")
    print('Protected requests use exactly one Authorization: Bearer prefix.')
    status, user = request('/auth/me', token)
    if status != 200:
        print('A fresh login token was rejected by /auth/me. Check server signing settings and active-user state.')
        return 1
    print('Server role:', user['role'])
    if user['role'] != 'student':
        print('Use a student account to reproduce the student workflow.')
        return 1
    status, rooms = request('/classrooms?limit=100', token)
    if status != 200:
        return 1
    if not rooms:
        print('No enrolled classrooms. Assignment access requires enrollment; no enrollment was changed.')
    failed = False
    for room in rooms:
        status, assignments = request(f"/classrooms/{room['id']}/assignments?limit=100", token)
        failed |= status != 200
        if status == 200:
            print(f'Visible published assignments on first page: {len(assignments)}')
            if assignments:
                status, _ = request('/assignments/' + assignments[0]['id'], token)
                failed |= status != 200
    print('No data was modified. No passwords, tokens, or assignment contents were printed.')
    return int(failed)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (URLError, TimeoutError, OSError, ValueError, KeyError):
        print('Diagnostic could not complete: confirm the local API is running and returns the documented JSON contract.')
        sys.exit(1)
