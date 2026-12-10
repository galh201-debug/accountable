"""`npm start`: serve the built app. Render says which port to use in $PORT."""

import os
import sys

import uvicorn

from . import db

LOCAL_PORT = 8000


def server_address(port: str | None) -> tuple[str, int]:
    """On a host that gives a port, listen to the outside. On this computer, only to itself."""
    return ("0.0.0.0", int(port)) if port else ("127.0.0.1", LOCAL_PORT)


def check_database() -> None:
    """Render's disk is wiped at each restart, so a local file there would lose everyone's records."""
    if os.environ.get("RENDER") and db.resolve_database().get_backend_name() == "sqlite":
        sys.exit("DATABASE_URL is not set. Enter it in the service's Environment settings on Render.")


def main() -> None:
    check_database()
    host, port = server_address(os.environ.get("PORT"))
    uvicorn.run("backend.app.main:app_from_env", factory=True, host=host, port=port)


if __name__ == "__main__":
    main()
