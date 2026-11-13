from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.assignments import router as assignments_router
from app.api.routes.classrooms import router as classrooms_router
from app.api.routes.auth import router as auth_router
from app.api.routes.health import router
from app.core.config import Settings, get_settings
from app.db.session import build_engine, build_session_factory


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine = build_engine(settings)  # Lazy connection; health never needs PostgreSQL.

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        try:
            yield
        finally:
            engine.dispose()

    development = settings.app_env == 'development'
    app = FastAPI(
        title='LabQuest API', version='0.1.0', lifespan=lifespan,
        docs_url='/docs' if development else None,
        redoc_url='/redoc' if development else None,
        openapi_url='/openapi.json' if development else None,
    )
    app.state.settings = settings
    app.state.session_factory = build_session_factory(engine)
    app.add_middleware(
        CORSMiddleware, allow_origins=settings.cors_origins,
        allow_credentials=False, allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allow_headers=['Accept', 'Content-Type', 'Authorization'],
    )
    @app.exception_handler(RequestValidationError)
    async def safe_validation_error(request, exc):
        # FastAPI's default validation response includes raw input, potentially passwords.
        return JSONResponse(status_code=422, content={'detail': [
            {'loc': list(error['loc']), 'type': error['type'], 'msg': 'Invalid input'}
            for error in exc.errors()
        ]})

    app.include_router(assignments_router, prefix='/api/v1')
    app.include_router(classrooms_router, prefix='/api/v1')
    app.include_router(auth_router, prefix='/api/v1')
    app.include_router(router, prefix='/api/v1')
    return app


app = create_app()
