"""Settings from the environment, or from the .env file at the repo root. The environment wins."""

import os
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


def read_env_file(path: Path) -> dict[str, str]:
    """The NAME=value lines of a settings file. Comments and blank lines are skipped."""
    if not path.is_file():
        return {}
    values = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        name, found, value = line.strip().partition("=")
        if found and not name.startswith("#"):
            values[name.removeprefix("export ").strip()] = _unquote(value.strip())
    return values


def _unquote(value: str) -> str:
    quoted = len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'"
    return value[1:-1] if quoted else value


def from_environment(name: str) -> str | None:
    return os.environ.get(name, "").strip() or None


def from_file(name: str) -> str | None:
    """Tests never read the file, and a name set in the environment, even to nothing, hides it."""
    if os.environ.get("ACCOUNTABLE_TESTING") or name in os.environ:
        return None
    return read_env_file(ENV_FILE).get(name) or None


def get(name: str) -> str | None:
    return from_environment(name) or from_file(name)
