from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.session import get_db

router = APIRouter(tags=['health'])


@router.get('/health')
def health():
    return {'status': 'healthy', 'application': 'labquest-api'}


@router.get('/ready')
def ready(db: Annotated[Session, Depends(get_db)]):
    try:
        db.execute(text('SELECT 1'))
    except SQLAlchemyError:
        return JSONResponse(
            status_code=503,
            content={'status': 'unavailable', 'application': 'labquest-api'},
        )
    return {'status': 'ready', 'application': 'labquest-api'}
