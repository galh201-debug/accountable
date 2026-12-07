"""Test setup. Every test gets its own fresh database file in a temporary folder (R-RUN-6)."""

import os
import tempfile
from datetime import date, datetime
from pathlib import Path

# Set before the app is imported: the normal database is off limits during a test run.
os.environ["ACCOUNTABLE_TESTING"] = "1"
os.environ["ACCOUNTABLE_DB"] = str(Path(tempfile.gettempdir()) / "accountable-tests" / "default.db")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.main import create_app  # noqa: E402

TODAY = date(2026, 3, 15)
NOW = datetime(2026, 3, 15, 10, 30, 0)


class Api:
    """A small wrapper around the test client that adds /api and returns JSON."""

    def __init__(self, client: TestClient, app):
        self.client = client
        self.app = app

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


@pytest.fixture
def make_api(tmp_path):
    """Build an API on a fresh database. Pass seed=True for the sample data."""
    count = 0

    def build(seed: bool = False, now: datetime = NOW) -> Api:
        nonlocal count
        count += 1
        app = create_app(tmp_path / f"test-{count}.db", seed_if_new=seed, now=lambda: now)
        return Api(TestClient(app), app)

    return build


@pytest.fixture
def api(make_api) -> Api:
    """An empty database, with the clock fixed at 15 March 2026."""
    return make_api()


@pytest.fixture
def seeded(make_api) -> Api:
    return make_api(seed=True)
