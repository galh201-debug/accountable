"""Who is asking: check the sign-in token Supabase issued and take the user from it.

A token is checked against Supabase's public key: its signature, expiry and audience.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any

import jwt
from fastapi import Depends, Request

from . import people
from .schemas import ApiError

ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
CLOCK_LEEWAY_SECONDS = 30


@dataclass(frozen=True)
class User:
    id: str
    email: str
    full_name: str | None

    @property
    def name(self) -> str:
        return self.full_name or self.email


class TokenVerifier:
    def __init__(self, key_for: Callable[[str], Any]):
        self._key_for = key_for

    @classmethod
    def for_supabase(cls, supabase_url: str) -> "TokenVerifier":
        """Fetches the project's public keys when first needed, and keeps them."""
        keys = jwt.PyJWKClient(f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json", cache_keys=True)
        return cls(lambda token: keys.get_signing_key_from_jwt(token).key)

    def user(self, token: str) -> User:
        try:
            claims = jwt.decode(
                token,
                self._key_for(token),
                algorithms=ALGORITHMS,
                audience=AUDIENCE,
                leeway=CLOCK_LEEWAY_SECONDS,
                options={"require": ["exp", "aud", "sub"]},
            )
        except jwt.PyJWKClientConnectionError as error:
            raise ApiError(503, "Can't check your sign-in right now. Try again in a moment.") from error
        except jwt.PyJWTError as error:
            raise _not_signed_in() from error
        return _user_from(claims)


def _user_from(claims: dict) -> User:
    if claims.get("is_anonymous"):
        raise _not_signed_in()
    full_name = str((claims.get("user_metadata") or {}).get("full_name") or "").strip()
    return User(id=claims["sub"], email=claims.get("email") or claims["sub"], full_name=full_name or None)


def _not_signed_in() -> ApiError:
    return ApiError(401, "You are not signed in.")


def signed_in_user(request: Request) -> User:
    """The user of this request's token. Their name is saved so records can show it."""
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise _not_signed_in()
    user = request.app.state.verifier.user(token)
    people.remember(request.app.state.engine, user.id, user.email, user.full_name)
    return user


CurrentUser = Annotated[User, Depends(signed_in_user)]
