from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import delete, select

from app.models.assignment import Assignment, Program, ReferenceSolution, TestCase
from app.services.classrooms import owned_classroom, visible_classroom
from app.schemas.assignment import FacultyAssignment, StudentAssignment


def missing():
    return HTTPException(status_code=404, detail='Assignment or program not found')


def get_assignment(db, assignment_id, user, write=False):
    # Read the immutable parent ID first; acquire classroom before assignment locks
    # consistently with the existing classroom deletion/ownership workflow.
    parent = db.scalar(select(Assignment.classroom_id).where(Assignment.id == assignment_id))
    if parent is None:
        raise missing()
    if write:
        owned_classroom(db, parent, user.id)
        item = db.scalar(select(Assignment).where(Assignment.id == assignment_id).with_for_update())
    else:
        visible_classroom(db, parent, user)
        item = db.scalar(select(Assignment).where(Assignment.id == assignment_id).with_for_update(read=True))
    if item is None or (user.role == 'student' and item.status != 'published'):
        raise missing()
    return item


def require_draft(assignment):
    if assignment.status != 'draft':
        raise HTTPException(status_code=409, detail='Unpublish the assignment before editing')


def get_program(db, assignment, program_id):
    item = db.scalar(select(Program).where(Program.id == program_id, Program.assignment_id == assignment.id))
    if item is None:
        raise missing()
    return item


def program_list(db, assignment_id):
    return db.scalars(select(Program).where(Program.assignment_id == assignment_id).order_by(Program.position, Program.id)).all()


def replace_program(db, program, data):
    values = data.model_dump(exclude={'reference_solutions', 'test_cases'})
    for key, value in values.items():
        setattr(program, key, value)
    db.flush()
    db.execute(delete(ReferenceSolution).where(ReferenceSolution.program_id == program.id))
    db.execute(delete(TestCase).where(TestCase.program_id == program.id))
    for solution in data.reference_solutions:
        db.add(ReferenceSolution(program_id=program.id, **solution.model_dump()))
    for case in data.test_cases:
        db.add(TestCase(program_id=program.id, **case.model_dump()))
    db.flush()


def publish_errors(db, assignment):
    errors = []
    items = program_list(db, assignment.id)
    if not items:
        errors.append('At least one program is required')
    for program in items:
        solutions = db.scalars(select(ReferenceSolution).where(ReferenceSolution.program_id == program.id)).all()
        cases = db.scalars(select(TestCase).where(TestCase.program_id == program.id)).all()
        if not program.problem_statement.strip() or not program.allowed_languages:
            errors.append(f'Program {program.id}: problem and languages required')
        if set(solution.language for solution in solutions) != set(program.allowed_languages):
            errors.append(f'Program {program.id}: reference solution required for each language')
        if not cases:
            errors.append(f'Program {program.id}: at least one test case required')
        if program.marks is not None and sum((case.marks for case in cases), Decimal(0)) != program.marks:
            errors.append(f'Program {program.id}: test weights must equal program marks')
    return errors


def serialize(db, assignment, user):
    faculty = user.role == 'faculty'
    payload = {key: getattr(assignment, key) for key in ['id', 'classroom_id', 'week_number', 'title', 'description', 'deadline', 'status', 'created_at', 'updated_at']}
    payload['programs'] = []
    for program in program_list(db, assignment.id):
        data = {key: getattr(program, key) for key in ['id', 'title', 'problem_statement', 'input_format', 'output_format', 'constraints', 'explanation_prompt', 'hints', 'allowed_languages', 'position', 'marks']}
        query = select(TestCase).where(TestCase.program_id == program.id)
        if not faculty:
            query = query.where(TestCase.visibility == 'public')
        data['test_cases'] = [{key: getattr(case, key) for key in ['input', 'expected_output', 'visibility', 'marks']} for case in db.scalars(query.order_by(TestCase.id)).all()]
        if faculty:
            data['reference_solutions'] = [{'language': solution.language, 'code': solution.code} for solution in db.scalars(select(ReferenceSolution).where(ReferenceSolution.program_id == program.id).order_by(ReferenceSolution.language)).all()]
        payload['programs'].append(data)
    return (FacultyAssignment if faculty else StudentAssignment)(**payload)


def protect_learning_records(db, assignment_id, program_id=None):
    from app.models.mvp import Draft, Submission
    for model in (Draft, Submission):
        query=select(model.id).join(Program,Program.id==model.program_id).where(Program.assignment_id==assignment_id)
        if program_id is not None: query=query.where(Program.id==program_id)
        if db.scalar(query.limit(1)) is not None:
            raise HTTPException(status_code=409,detail='Student learning records exist; preserve this question or assignment and create a new one instead')
