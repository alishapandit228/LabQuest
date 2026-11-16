"""Exercise HTTP login-issued tokens, not tokens manufactured by a fixture."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from tests.test_auth import auth, register, login
from tests.test_assignments import PROGRAM


@pytest.mark.parametrize('visibility', ['private', 'hidden'])
def test_login_to_published_assignment_and_hidden_privacy(auth, visibility):
    client, settings, _ = auth
    assert register(client, email='faculty@example.edu', role='faculty').status_code == 201
    faculty_login = login(client, email='faculty@example.edu')
    assert faculty_login.status_code == 200
    faculty = {'Authorization': 'Bearer ' + faculty_login.json()['access_token']}
    assert client.get('/api/v1/auth/me', headers=faculty).json()['role'] == 'faculty'
    assert register(client).status_code == 201
    student_login = login(client)
    assert student_login.status_code == 200
    token = student_login.json()['access_token']
    student = {'Authorization': 'Bearer ' + token}
    me = client.get('/api/v1/auth/me', headers=student)
    assert me.status_code == 200 and me.json()['role'] == 'student'

    created = client.post('/api/v1/classrooms', headers=faculty,
                          json={'name': 'Programming Lab', 'subject': 'C'})
    assert created.status_code == 201
    room = created.json()
    listing = f"/api/v1/classrooms/{room['id']}/assignments"
    assert client.get(listing, headers=student).status_code == 404
    joined = client.post('/api/v1/classrooms/join', headers=student,
                         json={'join_code': room['join_code']})
    assert joined.status_code == 201
    created = client.post(listing, headers=faculty,
                          json={'week_number': 1, 'title': 'Introduction to programming'})
    assert created.status_code == 201
    details = '/api/v1/assignments/' + created.json()['id']
    program = deepcopy(PROGRAM)
    program['test_cases'][1]['visibility'] = visibility
    added = client.post(details + '/programs', headers=faculty, json=program)
    assert added.status_code == 201, added.text
    assert {case['visibility'] for case in added.json()['programs'][0]['test_cases']} == {'public', 'private'}
    assert client.get(listing, headers=student).json() == []
    assert client.get(details, headers=student).status_code == 404
    assert client.post(details + '/publish', headers=faculty).status_code == 200

    now = datetime.now(timezone.utc)
    expired = jwt.encode({
        'sub': me.json()['id'], 'iss': settings.jwt_issuer, 'aud': 'labquest-client',
        'iat': now - timedelta(hours=1), 'nbf': now - timedelta(hours=1),
        'exp': now - timedelta(seconds=1),
    }, settings.jwt_secret.get_secret_value(), algorithm='HS256')
    for path in ['/api/v1/auth/me', listing, details]:
        for credentials in ['', 'Basic abc', 'Bearer broken', 'Bearer Bearer ' + token, 'Bearer ' + expired]:
            response = client.get(path, headers={'Authorization': credentials})
            assert response.status_code == 401
            assert response.headers['www-authenticate'] == 'Bearer'
    for path in [listing, details]:
        result = client.get(path, headers=student)
        assert result.status_code == 200
        assert 'PRIVATE_' not in result.text and 'reference_solutions' not in result.text
        assert result.headers['cache-control'] == 'no-store'
    assert client.post(details + '/publish', headers=student).status_code == 403
    faculty_detail = client.get(details, headers=faculty)
    assert faculty_detail.status_code == 200
    for secret in ['PRIVATE_INPUT_SENTINEL', 'PRIVATE_OUTPUT_SENTINEL', 'PRIVATE_SOLUTION_SENTINEL']:
        assert secret in faculty_detail.text

    # Editing must apply the same normalization and preserve privacy on republish.
    assert client.post(details + '/unpublish', headers=faculty).status_code == 200
    program_id = faculty_detail.json()['programs'][0]['id']
    program['test_cases'] = [program['test_cases'][1]]
    program['marks'] = '6'
    replaced = client.put(details + '/programs/' + program_id, headers=faculty, json=program)
    assert replaced.status_code == 200
    assert client.post(details + '/publish', headers=faculty).status_code == 200
    result = client.get(details, headers=student)
    assert result.json()['programs'][0]['test_cases'] == []
    assert 'PRIVATE_' not in result.text


@pytest.mark.parametrize('visibility', ['secret', '', None, 'PUBLIC'])
def test_invalid_visibility_is_still_rejected(visibility):
    from pydantic import ValidationError
    from app.schemas.assignment import CaseInput
    with pytest.raises(ValidationError):
        CaseInput(input='', expected_output='', visibility=visibility, marks=1)


def test_visibility_openapi_contract():
    from app.schemas.assignment import CaseInput
    assert CaseInput.model_json_schema(mode='validation')['properties']['visibility']['enum'] == ['public', 'private', 'hidden']
    assert CaseInput.model_json_schema(mode='serialization')['properties']['visibility']['enum'] == ['public', 'private']
