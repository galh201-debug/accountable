"""The Accountable API: FastAPI app, sign-in, routers, one error shape, and the built frontend."""

from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db, migrate, settings
from .auth import CurrentUser, TokenVerifier, signed_in_user
from .copilot import router as copilot
from .copilot.model import ModelClient, OpenRouterModel
from .routers import activities, contacts, dashboard, deals, organizations, pipeline, search
from .schemas import ApiError, validation_fields
from .seed import seed_database

DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(
    db_path: str | Path | None = None,
    *,
    seed_if_new: bool = True,
    now: Callable[[], datetime] = datetime.now,
    verifier: TokenVerifier | None = None,
    dist_dir: Path = DIST,
    model: ModelClient | None = None,
) -> FastAPI:
    verifier = verifier or _supabase_verifier()
    url = db.resolve_database(db_path)
    engine = db.make_engine(url)
    is_new = migrate.upgrade(engine)

    # No public /docs pages: they would list the whole API to anyone.
    app = FastAPI(title="Accountable", docs_url=None, redoc_url=None, openapi_url=None)
    app.state.engine = engine
    app.state.now = now
    app.state.database = url
    app.state.verifier = verifier
    app.state.model = model or OpenRouterModel.from_settings()

    if is_new and seed_if_new:  # R-RUN-5
        seed_database(engine, now().date())

    app.include_router(_public_routes())
    app.include_router(_signed_in_routes())
    _add_error_handlers(app)
    if (dist_dir / "index.html").is_file():
        _serve_frontend(app, dist_dir.resolve())
    return app


def _supabase_verifier() -> TokenVerifier:
    for name in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        if settings.get(name) is None:
            raise RuntimeError(f"{name} is not set. See docs/STATUS.md for the settings the app needs.")
    return TokenVerifier.for_supabase(settings.get("SUPABASE_URL") or "")


def _public_routes() -> APIRouter:
    api = APIRouter(prefix="/api")

    @api.get("/health")
    def health():
        return {"status": "ok"}

    @api.get("/config")
    def config():
        """What the browser needs to sign in. Both values are meant to be public."""
        return {
            "supabase_url": settings.get("SUPABASE_URL"),
            "supabase_publishable_key": settings.get("SUPABASE_PUBLISHABLE_KEY"),
        }

    return api


def _signed_in_routes() -> APIRouter:
    api = APIRouter(prefix="/api", dependencies=[Depends(signed_in_user)])

    @api.get("/me")
    def me(user: CurrentUser):
        return {"name": user.name, "email": user.email}

    for module in (organizations, contacts, deals, activities, pipeline, dashboard, search, copilot):
        api.include_router(module.router)
    return api


def _add_error_handlers(app: FastAPI) -> None:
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


def _serve_frontend(app: FastAPI, dist: Path) -> None:
    """The built app's files. Any other address gets the page, which reads the address itself."""

    @app.get("/{address:path}", include_in_schema=False)
    def frontend(address: str):
        if address == "api" or address.startswith("api/"):
            raise StarletteHTTPException(404, "Not Found")
        file = (dist / address).resolve()
        if file.is_relative_to(dist) and file.is_file():
            return FileResponse(file)
        if address.startswith("assets/"):
            raise StarletteHTTPException(404, "Not Found")
        # Always checked again, so a new deploy reaches open browsers.
        return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})


def app_from_env() -> FastAPI:
    """Entry point for uvicorn: `uvicorn backend.app.main:app_from_env --factory`."""
    return create_app()
