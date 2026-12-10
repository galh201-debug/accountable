"""The built app, served by the backend as Render runs it (R-RUN-7)."""

import pytest
import uvicorn
from fastapi.testclient import TestClient

from backend.app import serve
from backend.app.main import create_app
from backend.tests.conftest import verifier

PAGE = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def built(tmp_path, empty_database) -> TestClient:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(PAGE, encoding="utf-8")
    (dist / "assets" / "app.js").write_text("app()", encoding="utf-8")
    (tmp_path / "private.txt").write_text("private", encoding="utf-8")
    return TestClient(create_app(empty_database, verifier=verifier(), dist_dir=dist))


@pytest.mark.parametrize("address", ["/", "/deals/7", "/nowhere"])
def test_R_RUN_7_page_addresses_load_the_app(built, address):
    response = built.get(address)
    assert (response.status_code, response.text) == (200, PAGE)


def test_R_RUN_7_the_apps_files_are_served(built):
    assert built.get("/assets/app.js").text == "app()"
    assert built.get("/assets/gone.js").status_code == 404


def test_R_RUN_7_nothing_outside_the_built_app_is_served(built):
    assert built.get("/%2e%2e/private.txt").text == PAGE


def test_R_RUN_7_unknown_api_addresses_are_still_not_found(built):
    for address in ("/api/nothing", "/api"):
        response = built.get(address)
        assert (response.status_code, response.json()["detail"]) == (404, "Not Found")


@pytest.mark.parametrize("address", ["/docs", "/redoc", "/openapi.json"])
def test_R_AUTH_6_there_are_no_public_api_pages(built, address):
    assert built.get(address).text == PAGE


def test_R_RUN_7_without_a_build_only_the_api_is_served(tmp_path, empty_database):
    app = create_app(empty_database, verifier=verifier(), dist_dir=tmp_path / "missing")
    assert TestClient(app).get("/docs").status_code == 404


def test_R_RUN_7_on_render_it_will_not_start_on_a_file_that_would_be_lost(monkeypatch):
    monkeypatch.setattr(uvicorn, "run", lambda *_args, **_options: pytest.fail("it must not start"))
    monkeypatch.setenv("RENDER", "true")
    with pytest.raises(SystemExit, match="DATABASE_URL"):
        serve.main()


@pytest.mark.parametrize(
    ("port", "address"),
    [("10000", ("0.0.0.0", 10000)), (None, ("127.0.0.1", 8000))],
)
def test_R_RUN_7_the_app_starts_on_the_port_the_host_gives(monkeypatch, port, address):
    monkeypatch.delenv("RENDER", raising=False)
    started = {}
    monkeypatch.setattr(uvicorn, "run", lambda _app, **options: started.update(options))
    if port:
        monkeypatch.setenv("PORT", port)
    serve.main()
    assert (started["host"], started["port"]) == address
