from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
    app.state.session_factory = build_session_factory(engine)
    app.add_middleware(
        CORSMiddleware, allow_origins=settings.cors_origins,
        allow_credentials=False, allow_methods=['GET'], allow_headers=['Accept', 'Content-Type'],
    )
    app.include_router(router, prefix='/api/v1')
    return app


app = create_app()
