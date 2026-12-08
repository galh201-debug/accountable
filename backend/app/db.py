"""SQLite engine and table definitions (SQLAlchemy Core, no raw SQL)."""

import os
from pathlib import Path

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    insert,
)
from sqlalchemy.engine import Connection, Engine

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT / "data" / "accountable.db"

metadata = MetaData()


def _base_columns() -> list[Column]:
    return [
        Column("id", Integer, primary_key=True, autoincrement=True),
        Column("created_at", String, nullable=False),
        Column("updated_at", String, nullable=False),
    ]


organizations = Table(
    "organizations",
    metadata,
    *_base_columns(),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
)

contacts = Table(
    "contacts",
    metadata,
    *_base_columns(),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("status", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL")),
)

deals = Table(
    "deals",
    metadata,
    *_base_columns(),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL")),
    # R-DATA-6: deleting a contact clears it from its deals, the deals stay.
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL")),
    Column("stage", String, nullable=False),
    Column("value_cents", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", String),
    Column("position", Float, nullable=False),
)

activities = Table(
    "activities",
    metadata,
    *_base_columns(),
    Column("type", String, nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE")),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE")),
    Column("description", Text),
    Column("occurred_at", String, nullable=False),
    Column("follow_up_date", String),
    Column("done", Boolean, nullable=False, default=False),
    Column("kind", String, nullable=False, default="manual"),
    CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="activity_has_parent"),
)


def resolve_db_path(path: str | os.PathLike | None = None) -> Path:
    """The database file to use: the argument, else $ACCOUNTABLE_DB, else the default.

    While tests run (ACCOUNTABLE_TESTING is set) the normal database is off limits.
    """
    chosen = Path(path or os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB_PATH).resolve()
    if os.environ.get("ACCOUNTABLE_TESTING") and chosen == DEFAULT_DB_PATH.resolve():
        raise RuntimeError("Tests must not use the normal database file.")
    return chosen


def make_engine(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _foreign_keys_on(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def create_tables(engine: Engine) -> None:
    metadata.create_all(engine)


def insert_row(conn: Connection, table: Table, /, **values: object) -> int:
    """Insert one row and return its new id."""
    return conn.execute(insert(table).values(**values).returning(table.c.id)).scalar_one()
