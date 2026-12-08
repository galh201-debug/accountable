"""The Accountable API: FastAPI app, routers, one error shape, seed on a new database."""

from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .routers import activities, contacts, dashboard, deals, organizations, pipeline
from .schemas import ApiError, validation_fields


def create_app(
    db_path: str | Path | None = None,
    *,
    seed_if_new: bool = True,
    now: Callable[[], datetime] = datetime.now,
) -> FastAPI:
    path = db.resolve_db_path(db_path)
    is_new = not path.exists()
    engine = db.make_engine(path)
    db.create_tables(engine)

    app = FastAPI(title="Accountable")
    app.state.engine = engine
    app.state.now = now
    app.state.db_path = path

    if is_new and seed_if_new:  # R-RUN-5
        from .seed import seed_database

        seed_database(engine, now().date())

    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health():
        return {"status": "ok"}

    for module in (organizations, contacts, deals, activities, pipeline, dashboard):
        api.include_router(module.router)
    app.include_router(api)

    @app.exception_handler(ApiError)
    async def api_error(_request: Request, exc: ApiError):
        return JSONResponse({"detail": exc.detail, "fields": exc.fields}, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError):
        fields = validation_fields(list(exc.errors()))
        return JSONResponse({"detail": "Please fix the highlighted fields.", "fields": fields}, status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_request: Request, exc: StarletteHTTPException):
        return JSONResponse({"detail": str(exc.detail), "fields": {}}, status_code=exc.status_code)

    return app


def app_from_env() -> FastAPI:
    """Entry point for uvicorn: `uvicorn backend.app.main:app_from_env --factory`."""
    return create_app()
