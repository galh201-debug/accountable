"""Bring a database up to the latest tables, with the Alembic migrations in backend/migrations."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect
from sqlalchemy.engine import Engine

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
FIRST_TABLES = "0001"


def alembic_config() -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    return config


def upgrade(engine: Engine) -> bool:
    """Apply the missing migrations. True when the database had no tables before."""
    tables = inspect(engine)
    is_new = not tables.has_table("organizations")
    config = alembic_config()
    with engine.begin() as conn:
        config.attributes["connection"] = conn
        # A file made before there were migrations already has the first one's tables.
        if not is_new and not tables.has_table("alembic_version"):
            command.stamp(config, FIRST_TABLES)
        command.upgrade(config, "head")
    return is_new
