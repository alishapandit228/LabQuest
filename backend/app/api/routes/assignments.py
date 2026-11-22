from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from app.api.routes.classrooms import Database, Authenticated, Faculty
from app.models.assignment import Assignment, Program
from app.schemas.assignment import AssignmentCreate, AssignmentPatch, FacultyAssignment, StudentAssignment, ProgramInput, ReorderInput
from app.services.classrooms import owned_classroom, visible_classroom
from app.services import assignments as service

router = APIRouter(tags=['weekly assignments'])
ReadResult = FacultyAssignment | StudentAssignment


def no_cache(response: Response):
    response.headers['Cache-Control'] = 'no-store'


@router.post('/classrooms/{classroom_id}/assignments', response_model=FacultyAssignment, status_code=201)
def create(classroom_id: UUID, data: AssignmentCreate, db: Database, user: Faculty, response: Response):
    owned_classroom(db, classroom_id, user.id)
    item = Assignment(classroom_id=classroom_id, **data.model_dump())
    db.add(item); db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.get('/classrooms/{classroom_id}/assignments', response_model=list[ReadResult])
def list_assignments(classroom_id: UUID, db: Database, user: Authenticated, response: Response, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0)):
    visible_classroom(db, classroom_id, user)
    query = select(Assignment).where(Assignment.classroom_id == classroom_id)
    if user.role == 'student': query = query.where(Assignment.status == 'published')
    items = db.scalars(query.order_by(Assignment.week_number, Assignment.id).offset(offset).limit(limit).with_for_update(read=True)).all()
    no_cache(response)
    return [service.serialize(db, item, user) for item in items]


@router.get('/assignments/{assignment_id}', response_model=ReadResult)
def details(assignment_id: UUID, db: Database, user: Authenticated, response: Response):
    item = service.get_assignment(db, assignment_id, user)
    no_cache(response)
    return service.serialize(db, item, user)


@router.patch('/assignments/{assignment_id}', response_model=FacultyAssignment)
def edit(assignment_id: UUID, data: AssignmentPatch, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.require_draft(item)
    for key, value in data.model_dump(exclude_unset=True).items(): setattr(item, key, value)
    db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.delete('/assignments/{assignment_id}', status_code=204)
def delete(assignment_id: UUID, db: Database, user: Faculty):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.protect_learning_records(db,item.id)
    db.delete(item); db.commit()
    return Response(status_code=204)


@router.post('/assignments/{assignment_id}/programs', response_model=FacultyAssignment, status_code=201)
def add_program(assignment_id: UUID, data: ProgramInput, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.require_draft(item)
    items = service.program_list(db, item.id)
    if len(items) >= 100: raise HTTPException(409, 'Maximum 100 programs per assignment')
    program = Program(assignment_id=item.id, position=len(items))
    # Set required fields before flush in the aggregate replacement helper.
    for key, value in data.model_dump(exclude={'reference_solutions', 'test_cases'}).items(): setattr(program, key, value)
    db.add(program)
    service.replace_program(db, program, data)
    item.updated_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.put('/assignments/{assignment_id}/programs/{program_id}', response_model=FacultyAssignment)
def replace_program(assignment_id: UUID, program_id: UUID, data: ProgramInput, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.require_draft(item)
    service.replace_program(db, service.get_program(db, item, program_id), data)
    item.updated_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.delete('/assignments/{assignment_id}/programs/{program_id}', status_code=204)
def delete_program(assignment_id: UUID, program_id: UUID, db: Database, user: Faculty):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.require_draft(item)
    service.protect_learning_records(db,item.id,program_id)
    db.delete(service.get_program(db, item, program_id)); db.flush()
    for position, program in enumerate(service.program_list(db, item.id)): program.position = position
    item.updated_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


@router.post('/assignments/{assignment_id}/reorder', response_model=FacultyAssignment)
def reorder(assignment_id: UUID, data: ReorderInput, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    service.require_draft(item)
    items = {program.id: program for program in service.program_list(db, item.id)}
    if len(data.program_ids) != len(items) or set(data.program_ids) != set(items):
        raise HTTPException(422, 'Provide every program ID exactly once')
    for position, program_id in enumerate(data.program_ids): items[program_id].position = position
    item.updated_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.post('/assignments/{assignment_id}/publish', response_model=FacultyAssignment)
def publish(assignment_id: UUID, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    errors = service.publish_errors(db, item)
    if errors: raise HTTPException(422, detail=errors)
    from app.api.routes.portal import notify_class, audit
    item.status = 'published'
    notify_class(db,item.classroom_id,'A weekly assignment has been published.',f'/assignments/{item.id}')
    audit(db,user,'assignment.publish',item.id)
    db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)


@router.post('/assignments/{assignment_id}/unpublish', response_model=FacultyAssignment)
def unpublish(assignment_id: UUID, db: Database, user: Faculty, response: Response):
    item = service.get_assignment(db, assignment_id, user, write=True)
    item.status = 'draft'; db.commit(); db.refresh(item)
    no_cache(response)
    return service.serialize(db, item, user)
