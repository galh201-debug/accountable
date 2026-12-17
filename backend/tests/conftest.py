"""Test setup. Every test gets its own copy of an empty database in a temporary folder (R-RUN-6).

Sign-in tokens are signed here with a key made for the test run, so no test needs Supabase.
"""

import os
import shutil
import tempfile
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

# Set before the app is imported: the normal database and the real settings are off limits during a test run.
os.environ["ACCOUNTABLE_TESTING"] = "1"
os.environ["ACCOUNTABLE_DB"] = str(Path(tempfile.gettempdir()) / "accountable-tests" / "default.db")
for name in (
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "PORT",
    "OPENROUTER_API_KEY",
    "OPENROUTER_MODEL",
    "OPENROUTER_BASE_URL",
):
    os.environ.pop(name, None)

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from backend.app import db, migrate
from backend.app.auth import TokenVerifier
from backend.app.main import create_app
from backend.app.seed import seed_database

TODAY = date(2026, 3, 15)
NOW = datetime(2026, 3, 15, 10, 30, 0)

SIGNING_KEY = ec.generate_private_key(ec.SECP256R1())
ADA = {"sub": "user-ada", "email": "ada@example.com", "full_name": "Ada Admin"}
BEN = {"sub": "user-ben", "email": "ben@example.com", "full_name": "Ben Builder"}


def verifier() -> TokenVerifier:
    return TokenVerifier(lambda _token: SIGNING_KEY.public_key())


def make_token(person: dict = ADA, *, key=SIGNING_KEY, expires_in: int = 3600, audience: str = "authenticated") -> str:
    """A token shaped like Supabase's."""
    claims = {
        "sub": person["sub"],
        "email": person["email"],
        "user_metadata": {"full_name": person["full_name"]} if person.get("full_name") else {},
        "aud": audience,
        "exp": datetime.now(UTC) + timedelta(seconds=expires_in),
    }
    return jwt.encode(claims, key, algorithm="ES256")


def auth_header(person: dict = ADA) -> dict[str, str]:
    return {"Authorization": f"Bearer {make_token(person)}"}


class Api:
    """A small wrapper around the test client that signs in, adds /api and returns JSON."""

    def __init__(self, app, person: dict = ADA, client: TestClient | None = None):
        self.app = app
        self.client = client or TestClient(app)
        self.client.headers.update(auth_header(person))

    def signed_in_as(self, person: dict) -> "Api":
        """The same app and database, for another person."""
        return Api(self.app, person)

    def request(self, method: str, path: str, expect: int | None = None, **kwargs):
        response = self.client.request(method, f"/api{path}", **kwargs)
        if expect is not None:
            assert response.status_code == expect, f"{method} {path}: {response.status_code} {response.text}"
        return response

    def get(self, path, expect=200, **kw):
        return self.request("GET", path, expect, **kw).json()

    def post(self, path, body=None, expect=201):
        response = self.request("POST", path, expect, json=body if body is not None else {})
        return response.json() if response.content else None

    def patch(self, path, body, expect=200):
        return self.request("PATCH", path, expect, json=body).json()

    def delete(self, path, expect=204):
        response = self.request("DELETE", path, expect)
        return response.json() if response.content else None

    # Short helpers to build records
    def org(self, name="Acme", **extra):
        return self.post("/organizations", {"name": name, **extra})

    def contact(self, name="Ada Lovelace", status="lead", **extra):
        return self.post("/contacts", {"name": name, "status": status, **extra})

    def deal(self, name="Big deal", stage="New", value_cents=100_000, **extra):
        return self.post("/deals", {"name": name, "stage": stage, "value_cents": value_cents, **extra})

    def activity(self, **body):
        return self.post("/activities", {"type": "note", **body})


@pytest.fixture(scope="session")
def empty_database(tmp_path_factory) -> Path:
    """Migrated once, then copied for each test, which is much quicker than migrating every time."""
    path = tmp_path_factory.mktemp("template") / "empty.db"
    engine = db.make_engine(db.sqlite_url(path))
    migrate.upgrade(engine)
    engine.dispose()
    return path


@pytest.fixture
def make_api(tmp_path, empty_database):
    """Build an API on a fresh database. Pass seed=True for the sample data."""
    engines = []

    def build(seed: bool = False, now: datetime = NOW, model=None) -> Api:
        path = tmp_path / f"test-{len(engines) + 1}.db"
        shutil.copy(empty_database, path)
        app = create_app(path, now=lambda: now, verifier=verifier(), model=model)
        engines.append(app.state.engine)
        if seed:
            seed_database(app.state.engine, now.date())
        return Api(app)

    yield build
    for engine in engines:
        engine.dispose()


@pytest.fixture
def api(make_api) -> Api:
    """An empty database, with the clock fixed at 15 March 2026."""
    return make_api()


@pytest.fixture
def seeded(make_api) -> Api:
    return make_api(seed=True)
