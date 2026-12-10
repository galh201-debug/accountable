"""Which database to use, its engine and the table definitions (SQLAlchemy Core, no raw SQL)."""

import os
from pathlib import Path

from sqlalchemy import (
    BigInteger,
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
from sqlalchemy.engine import URL, Connection, Engine, make_url

from . import settings

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT / "data" / "accountable.db"

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
# SQLite integers are already 64-bit. Postgres needs to be told, or deals over about $21 million overflow.
MONEY = BigInteger().with_variant(Integer, "sqlite")

metadata = MetaData()


def _base_columns() -> list[Column]:
    return [
        Column("id", Integer, primary_key=True, autoincrement=True),
        Column("created_at", String, nullable=False),
        Column("updated_at", String, nullable=False),
    ]


def _author_columns() -> list[Column]:
    """Who added a record and who last changed it. Empty for the sample data."""
    return [Column("created_by", String), Column("updated_by", String)]


people = Table(
    "people",
    metadata,
    Column("id", String, primary_key=True),  # the user id Supabase gives
    Column("email", String, nullable=False),
    Column("full_name", String),
)


organizations = Table(
    "organizations",
    metadata,
    *_base_columns(),
    *_author_columns(),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
)

contacts = Table(
    "contacts",
    metadata,
    *_base_columns(),
    *_author_columns(),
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
    *_author_columns(),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL")),
    # R-DATA-6: deleting a contact clears it from its deals, the deals stay.
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL")),
    Column("stage", String, nullable=False),
    Column("value_cents", MONEY, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", String),
    Column("position", Float, nullable=False),
)

activities = Table(
    "activities",
    metadata,
    *_base_columns(),
    *_author_columns(),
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
    """The SQLite file to use: the argument, else $ACCOUNTABLE_DB, else the default.

    While tests run (ACCOUNTABLE_TESTING is set) the normal database is off limits.
    """
    chosen = Path(path or os.environ.get("ACCOUNTABLE_DB") or DEFAULT_DB_PATH).resolve()
    if os.environ.get("ACCOUNTABLE_TESTING") and chosen == DEFAULT_DB_PATH.resolve():
        raise RuntimeError("Tests must not use the normal database file.")
    return chosen


def sqlite_url(path: str | os.PathLike | None = None) -> URL:
    return URL.create("sqlite", database=str(resolve_db_path(path)))


def postgres_url(address: str) -> URL:
    """Supabase gives a postgresql:// address. Say which driver opens it."""
    url = make_url(address.replace("postgres://", "postgresql://", 1))
    return url.set(drivername="postgresql+psycopg") if url.get_backend_name() == "postgresql" else url


def resolve_database(path: str | os.PathLike | None = None) -> URL:
    """The database to use.

    A file asked for by name wins. Then DATABASE_URL and ACCOUNTABLE_DB from the environment, then
    DATABASE_URL from the settings file, then the local file.
    """
    if path is not None:
        return sqlite_url(path)
    address = settings.from_environment("DATABASE_URL")
    if address is None and not os.environ.get("ACCOUNTABLE_DB"):
        address = settings.from_file("DATABASE_URL")
    if address is None:
        return sqlite_url()
    url = postgres_url(address)
    if os.environ.get("ACCOUNTABLE_TESTING") and not is_local(url):
        raise RuntimeError("Tests must not use a database on another computer.")
    return url


def is_local(url: URL) -> bool:
    """Whether the database is on this computer."""
    if url.get_backend_name() == "sqlite":
        return True
    return url.host in LOCAL_HOSTS and "host" not in url.query


def make_engine(url: URL) -> Engine:
    if url.get_backend_name() == "sqlite":
        return _sqlite_engine(url)
    # Supabase closes idle connections, so check each one before using it.
    return create_engine(url, pool_pre_ping=True)


def _sqlite_engine(url: URL) -> Engine:
    Path(url.database or "").parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url)

    @event.listens_for(engine, "connect")
    def _set_up(dbapi_connection, _record):
        # SQLite only lowercases English letters. Search needs all of them, as Postgres does.
        dbapi_connection.create_function("lower", 1, _lowercase, deterministic=True)
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


def _lowercase(value: object) -> object:
    return value.lower() if isinstance(value, str) else value


def insert_row(conn: Connection, table: Table, /, **values: object) -> int:
    """Insert one row and return its new id."""
    return conn.execute(insert(table).values(**values).returning(table.c.id)).scalar_one()
