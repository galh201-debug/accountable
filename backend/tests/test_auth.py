"""Sign-in: every API route needs a valid token, and the user comes only from it (R-AUTH-*)."""

import re

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app import auth, db
from backend.app.main import create_app
from backend.tests.conftest import ADA, SIGNING_KEY, make_token

PUBLIC = {"/api/health", "/api/config"}
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())

BAD_TOKENS = {
    "no token": None,
    "not a token": "nonsense",
    "bad signature": make_token(key=OTHER_KEY),
    "expired": make_token(expires_in=-3600),
    "wrong audience": make_token(audience="anon"),
    "no expiry": jwt.encode({"sub": "x", "aud": "authenticated"}, SIGNING_KEY, algorithm="ES256"),
    "shared-secret signature": jwt.encode(
        {"sub": "x", "aud": "authenticated", "exp": 9_999_999_999}, "k" * 32, algorithm="HS256"
    ),
    "anonymous user": jwt.encode(
        {"sub": "x", "aud": "authenticated", "exp": 9_999_999_999, "is_anonymous": True}, SIGNING_KEY, algorithm="ES256"
    ),
}


def api_calls(app) -> list[tuple[str, str]]:
    """Every API route the app has, read from the app, so a new one can't be missed."""
    return [(method.upper(), path) for path, methods in app.openapi()["paths"].items() for method in methods]


def headers(token: str | None) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"} if token else {}


@pytest.fixture
def signed_out(api) -> TestClient:
    return TestClient(api.app)


def test_R_AUTH_1_every_route_but_health_and_config_is_checked(api, signed_out):
    calls = api_calls(api.app)
    assert len(calls) > 25
    open_routes = {path for method, path in calls if send(signed_out, method, path).status_code != 401}
    assert open_routes == PUBLIC


def send(client: TestClient, method: str, path: str, token: str | None = None):
    return client.request(method, re.sub(r"\{\w+\}", "1", path), headers=headers(token))


@pytest.mark.parametrize("token", BAD_TOKENS.values(), ids=BAD_TOKENS.keys())
def test_R_AUTH_2_a_bad_token_is_refused_on_every_route(api, signed_out, token):
    for method, path in api_calls(api.app):
        if path not in PUBLIC:
            response = send(signed_out, method, path, token)
            assert response.status_code == 401, f"{method} {path}"
            assert response.json() == {"detail": "You are not signed in.", "fields": {}}


def test_R_AUTH_1_health_and_config_need_no_sign_in(signed_out, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://supabase.test")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "publishable")
    assert signed_out.get("/api/health").json() == {"status": "ok"}
    assert signed_out.get("/api/config").json() == {
        "supabase_url": "http://supabase.test",
        "supabase_publishable_key": "publishable",
    }


def test_R_AUTH_3_a_user_named_in_the_request_is_ignored(api):
    body = {"name": "Acme", "created_by": "user-ben", "updated_by": "user-ben"}
    org = api.post("/organizations?user_id=user-ben", body)
    assert org["created_by_name"] == ADA["full_name"]
    with api.app.state.engine.connect() as conn:
        saved = conn.execute(select(db.organizations)).one()
    assert (saved.created_by, saved.updated_by) == (ADA["sub"], ADA["sub"])


def test_R_AUTH_4_me_gives_the_full_name(api):
    assert api.get("/me") == {"name": "Ada Admin", "email": "ada@example.com"}


def test_R_AUTH_4_me_gives_the_email_when_there_is_no_name(api):
    nameless = api.signed_in_as({"sub": "user-cat", "email": "cat@example.com", "full_name": ""})
    assert nameless.get("/me") == {"name": "cat@example.com", "email": "cat@example.com"}


def test_a_sign_in_that_cannot_be_checked_is_not_called_signed_out(make_api):
    api = make_api()

    def unreachable(_token):
        raise jwt.PyJWKClientConnectionError("offline")

    api.app.state.verifier = auth.TokenVerifier(unreachable)
    assert "Try again" in api.get("/me", expect=503)["detail"]


def test_the_keys_come_from_the_supabase_project(monkeypatch):
    asked = []

    class Keys:
        def __init__(self, address, **_options):
            asked.append(address)

        def get_signing_key_from_jwt(self, _token):
            return type("Key", (), {"key": SIGNING_KEY.public_key()})

    monkeypatch.setattr(jwt, "PyJWKClient", Keys)
    user = auth.TokenVerifier.for_supabase("https://x.supabase.co/").user(make_token())
    assert asked == ["https://x.supabase.co/auth/v1/.well-known/jwks.json"]
    assert user.name == "Ada Admin"


def test_the_app_will_not_start_without_a_supabase_address(tmp_path):
    with pytest.raises(RuntimeError, match="SUPABASE_URL"):
        create_app(tmp_path / "none.db")


def test_the_app_will_not_start_without_a_publishable_key(tmp_path, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://127.0.0.1:1")
    with pytest.raises(RuntimeError, match="PUBLISHABLE_KEY"):
        create_app(tmp_path / "none.db")


def test_the_supabase_address_is_read_from_the_settings(tmp_path, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://127.0.0.1:1")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "publishable")
    app = create_app(tmp_path / "set.db", seed_if_new=False)
    assert isinstance(app.state.verifier, auth.TokenVerifier)
