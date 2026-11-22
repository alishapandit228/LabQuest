from copy import deepcopy
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, func
from sqlalchemy.orm import Session

from tests.test_classrooms import classroom_api, create, enroll
from app.models.assignment import Assignment, Program, ReferenceSolution, TestCase as Case

PROGRAM = {'title': 'Sum', 'problem_statement': 'Add two numbers.', 'hints': 'Use addition.', 'allowed_languages': ['Python'], 'marks': '10.00', 'reference_solutions': [{'language': 'Python', 'code': 'PRIVATE_SOLUTION_SENTINEL'}], 'test_cases': [{'input': '1 2', 'expected_output': '3', 'visibility': 'public', 'marks': '4'}, {'input': 'PRIVATE_INPUT_SENTINEL', 'expected_output': 'PRIVATE_OUTPUT_SENTINEL', 'visibility': 'private', 'marks': '6'}]}


@pytest.fixture
def assignment_api(classroom_api):
    client, ids, engine = classroom_api
    room = create(client, ids).json()
    enroll(client, ids, room)
    result = client.post(f"/api/v1/classrooms/{room['id']}/assignments", headers=ids['owner']['headers'], json={'week_number': 1, 'title': 'Week One'})
    assert result.status_code == 201, result.text
    return client, ids, engine, room, result.json()


def add(client, ids, assignment, data=None):
    return client.post(f"/api/v1/assignments/{assignment['id']}/programs", headers=ids['owner']['headers'], json=deepcopy(PROGRAM if data is None else data))


def test_crud_publish_visibility(assignment_api):
    client, ids, engine, room, item = assignment_api
    url = f"/api/v1/assignments/{item['id']}"
    listing = f"/api/v1/classrooms/{room['id']}/assignments"
    assert client.get(url, headers=ids['student']['headers']).status_code == 404
    assert client.get(listing, headers=ids['student']['headers']).json() == []
    assert client.post(url+'/publish', headers=ids['owner']['headers']).status_code == 422
    result = add(client, ids, item)
    assert result.status_code == 201, result.text
    program = result.json()['programs'][0]
    assert program['reference_solutions'][0]['code'] == 'PRIVATE_SOLUTION_SENTINEL'
    assert len(program['test_cases']) == 2
    assert client.patch(url, headers=ids['owner']['headers'], json={'title': 'Updated', 'description': 'Learn addition'}).status_code == 200
    assert client.post(url+'/publish', headers=ids['owner']['headers']).status_code == 200
    for path in [url, listing]:
        response = client.get(path, headers=ids['student']['headers'])
        assert response.status_code == 200
        for secret in ['PRIVATE_SOLUTION_SENTINEL', 'PRIVATE_INPUT_SENTINEL', 'PRIVATE_OUTPUT_SENTINEL', 'reference_solutions', 'private']:
            assert secret not in response.text
    response = client.get(url, headers=ids['student']['headers']).json()
    assert response['programs'][0]['hints'] == 'Use addition.'
    assert len(response['programs'][0]['test_cases']) == 1
    assert client.get(url, headers=ids['owner']['headers']).headers['cache-control'] == 'no-store'
    assert client.patch(url, headers=ids['owner']['headers'], json={'title': 'blocked'}).status_code == 409
    assert add(client, ids, item).status_code == 409
    assert client.delete(url+f"/programs/{program['id']}", headers=ids['owner']['headers']).status_code == 409
    assert client.post(url+'/unpublish', headers=ids['owner']['headers']).status_code == 200
    assert client.get(url, headers=ids['student']['headers']).status_code == 404
    changed = deepcopy(PROGRAM); changed['reference_solutions'] = []; changed['test_cases'] = []
    assert client.put(url+f"/programs/{program['id']}", headers=ids['owner']['headers'], json=changed).status_code == 200
    assert client.post(url+'/publish', headers=ids['owner']['headers']).status_code == 422
    assert client.put(url+f"/programs/{program['id']}", headers=ids['owner']['headers'], json=PROGRAM).status_code == 200
    assert client.delete(f"/api/v1/classrooms/{room['id']}", headers=ids['owner']['headers']).status_code == 409
    assert client.delete(url, headers=ids['owner']['headers']).status_code == 204
    with Session(engine) as db:
        for model in [Assignment, Program, ReferenceSolution, Case]:
            assert db.scalar(select(func.count()).select_from(model)) == 0
    assert client.delete(f"/api/v1/classrooms/{room['id']}", headers=ids['owner']['headers']).status_code == 204


def test_permissions_and_parent_binding(assignment_api):
    client, ids, _, room, item = assignment_api
    url = f"/api/v1/assignments/{item['id']}"
    other_room = create(client, ids, owner='other').json()
    assert client.post(f"/api/v1/classrooms/{room['id']}/assignments", headers=ids['student']['headers'], json={'title':'x','week_number':1}).status_code == 403
    for actor in ['other', 'stranger']:
        assert client.get(url, headers=ids[actor]['headers']).status_code == 404
        assert client.get(f"/api/v1/classrooms/{room['id']}/assignments", headers=ids[actor]['headers']).status_code == 404
    for method, path, body in [('patch',url,{'title':'x'}),('delete',url,None),('post',url+'/publish',None),('post',url+'/programs',PROGRAM)]:
        for actor, code in [('student',403),('other',404)]:
            response = getattr(client,method)(path, headers=ids[actor]['headers'], **({'json':body} if body else {}))
            assert response.status_code == code, response.text
    assert client.get(url).status_code == 401
    assert client.get('/api/v1/assignments/not-uuid', headers=ids['owner']['headers']).status_code == 422
    assert client.get('/api/v1/assignments/'+str(uuid4()), headers=ids['owner']['headers']).status_code == 404
    assert client.put(url+'/programs/'+str(uuid4()), headers=ids['owner']['headers'], json=PROGRAM).status_code == 404


def test_reorder_and_program_deletion(assignment_api):
    client, ids, _, _, item = assignment_api
    url = f"/api/v1/assignments/{item['id']}"
    add(client, ids, item)
    result = add(client, ids, item).json()
    first, second = [program['id'] for program in result['programs']]
    response = client.post(url+'/reorder', headers=ids['owner']['headers'], json={'program_ids':[second,first]})
    assert [p['id'] for p in response.json()['programs']] == [second,first]
    for order in [[first,first], [first], [str(uuid4()),second]]:
        assert client.post(url+'/reorder', headers=ids['owner']['headers'], json={'program_ids':order}).status_code == 422
    assert client.delete(url+'/programs/'+second, headers=ids['owner']['headers']).status_code == 204
    assert client.get(url, headers=ids['owner']['headers']).json()['programs'][0]['position'] == 0


@pytest.mark.parametrize('patch', [{'allowed_languages':['Ruby']}, {'allowed_languages':[]}, {'allowed_languages':['Python','Python']}, {'title':' '}, {'problem_statement':' '}, {'marks':-1}, {'marks':'NaN'}, {'test_cases':[{'input':'x','expected_output':'y','visibility':'public','marks':0}]}, {'reference_solutions':[{'language':'C','code':'x'}]}, {'owner_id':str(uuid4())}])
def test_invalid_program_input(assignment_api, patch):
    client, ids, _, _, item = assignment_api
    assert add(client, ids, item, deepcopy(PROGRAM) | patch).status_code == 422


@pytest.mark.parametrize('patch', [{'reference_solutions':[]}, {'test_cases':[]}, {'marks':'11'}, {'allowed_languages':['Python','Java']}])
def test_publication_requirements(assignment_api, patch):
    client, ids, _, _, item = assignment_api
    assert add(client, ids, item, deepcopy(PROGRAM) | patch).status_code == 201
    assert client.post(f"/api/v1/assignments/{item['id']}/publish", headers=ids['owner']['headers']).status_code == 422


def test_migration_roundtrip():
    engine = create_engine('sqlite://')
    with engine.begin() as connection:
        connection.exec_driver_sql('PRAGMA foreign_keys=ON')
        config = Config('alembic.ini'); config.attributes['connection'] = connection
        command.upgrade(config,'0004_assignments')
        assert {'assignments','programs','reference_solutions','test_cases'} <= set(inspect(connection).get_table_names())
        assert connection.exec_driver_sql('SELECT version_num FROM alembic_version').scalar() == '0004_assignments'
        command.downgrade(config,'0003_classrooms')
        assert set(inspect(connection).get_table_names()) == {'alembic_version','users','classrooms','classroom_memberships'}
    engine.dispose()


def test_private_only_cases_and_optional_marks(assignment_api):
    client, ids, _, _, item = assignment_api
    data = deepcopy(PROGRAM)
    data['test_cases'] = [data['test_cases'][1]]
    data['marks'] = None
    assert add(client, ids, item, data).status_code == 201
    url = f"/api/v1/assignments/{item['id']}"
    assert client.post(url+'/publish', headers=ids['owner']['headers']).status_code == 200
    result = client.get(url, headers=ids['student']['headers'])
    assert result.json()['programs'][0]['test_cases'] == []
    assert 'PRIVATE_' not in result.text and 'reference_solutions' not in result.text


def test_assignment_validation_and_cross_assignment_program(assignment_api):
    client, ids, _, room, item = assignment_api
    base = f"/api/v1/classrooms/{room['id']}/assignments"
    for data in [{'week_number':0, 'title':'x'}, {'week_number':True, 'title':'x'}, {'week_number':1,'title':' '}, {'week_number':1,'title':'x','status':'published'}]:
        assert client.post(base, headers=ids['owner']['headers'], json=data).status_code == 422
    url = f"/api/v1/assignments/{item['id']}"
    for data in [{}, {'title':None}, {'week_number':0}, {'status':'published'}, {'classroom_id':room['id']}]:
        assert client.patch(url, headers=ids['owner']['headers'], json=data).status_code == 422
    program = add(client, ids, item).json()['programs'][0]
    second = client.post(base, headers=ids['owner']['headers'], json={'week_number':2, 'title':'Second'}).json()
    wrong = f"/api/v1/assignments/{second['id']}/programs/{program['id']}"
    assert client.put(wrong, headers=ids['owner']['headers'], json=PROGRAM).status_code == 404
    assert client.delete(wrong, headers=ids['owner']['headers']).status_code == 404
