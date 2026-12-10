"""Which database is used, the migrations, and what Postgres needs (R-DATA-*, R-RUN-*)."""

import io
import shutil

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import BigInteger, inspect, select

from backend.app import cli_seed, db, migrate, settings
from backend.app.main import create_app
from backend.tests.conftest import NOW, Api, verifier

SUPABASE = "postgresql://postgres.abc:secret@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"


@pytest.fixture
def real_settings(monkeypatch, tmp_path):
    """The settings as outside tests, with a stand-in for the file at the repo root."""
    file = tmp_path / "settings"
    monkeypatch.setattr(settings, "ENV_FILE", file)
    monkeypatch.delenv("ACCOUNTABLE_TESTING")
    monkeypatch.delenv("ACCOUNTABLE_DB")
    return file


def test_R_DATA_8_the_local_file_is_used_without_a_setting(real_settings):
    assert db.resolve_database().database == str(db.DEFAULT_DB_PATH.resolve())


def test_R_DATA_8_the_setting_chooses_postgres_with_its_driver(real_settings):
    real_settings.write_text(f'# comment\n\nexport DATABASE_URL="{SUPABASE}"\n', encoding="utf-8")
    url = db.resolve_database()
    assert (url.drivername, url.host) == ("postgresql+psycopg", "aws-0-eu-west-1.pooler.supabase.com")


def test_R_DATA_8_the_environment_wins_over_the_settings_file(real_settings, monkeypatch, tmp_path):
    real_settings.write_text(f"DATABASE_URL={SUPABASE}\n", encoding="utf-8")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "chosen.db"))
    assert db.resolve_database().database == str(tmp_path / "chosen.db")
    monkeypatch.delenv("ACCOUNTABLE_DB")
    monkeypatch.setenv("DATABASE_URL", "")  # set to nothing: the file's value is hidden
    assert db.resolve_database().get_backend_name() == "sqlite"
    monkeypatch.setenv("DATABASE_URL", "postgresql://me@localhost/mine")
    assert db.resolve_database().host == "localhost"


def test_R_RUN_6_tests_never_read_the_settings_file(monkeypatch, tmp_path):
    file = tmp_path / "settings"
    file.write_text(f"DATABASE_URL={SUPABASE}\nSUPABASE_URL=https://abc.supabase.co\n", encoding="utf-8")
    monkeypatch.setattr(settings, "ENV_FILE", file)
    assert settings.get("SUPABASE_URL") is None
    assert db.resolve_database().get_backend_name() == "sqlite"


def test_R_RUN_6_tests_refuse_a_database_on_another_computer(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", SUPABASE)
    with pytest.raises(RuntimeError, match="another computer"):
        db.resolve_database()


@pytest.mark.parametrize(
    "address",
    [SUPABASE, "postgresql://me@localhost/mine?host=db.example.com"],
)
def test_R_RUN_3_seed_refuses_a_database_that_is_not_on_this_computer(real_settings, monkeypatch, address):
    monkeypatch.setenv("DATABASE_URL", address)
    monkeypatch.setattr(db, "make_engine", lambda _url: pytest.fail("it must not even connect"))
    with pytest.raises(SystemExit, match="Not seeding"):
        cli_seed.main()


def test_R_RUN_5_a_database_is_seeded_once_and_not_again_after_everything_is_deleted(tmp_path):
    def start() -> Api:
        return Api(create_app(tmp_path / "once.db", now=lambda: NOW, verifier=verifier()))

    first = start()
    for org in first.get("/organizations"):
        first.delete(f"/organizations/{org['id']}")
    assert start().get("/organizations") == []


def schema_differences(engine) -> list:
    with engine.connect() as conn:
        return compare_metadata(MigrationContext.configure(conn), db.metadata)


def test_R_DATA_9_migrations_give_the_same_tables_as_the_code(empty_database):
    assert schema_differences(db.make_engine(db.sqlite_url(empty_database))) == []


def old_local_file(path):
    """A file as the app made it before migrations: today's first tables and no record of a version."""
    engine = db.make_engine(db.sqlite_url(path))
    config = migrate.alembic_config()
    with engine.begin() as conn:
        config.attributes["connection"] = conn
        command.upgrade(config, migrate.FIRST_TABLES)
        conn.exec_driver_sql("DROP TABLE alembic_version")
        conn.exec_driver_sql(
            "INSERT INTO organizations (created_at, updated_at, name) VALUES ('2026-01-01', '2026-01-01', 'Kept Ltd')"
        )
        conn.exec_driver_sql(
            "INSERT INTO contacts (created_at, updated_at, name, status, organization_id) "
            "VALUES ('2026-01-01', '2026-01-01', 'Kept Person', 'lead', 1)"
        )
    return engine


def test_R_DATA_9_an_old_local_file_is_upgraded_without_losing_anything(tmp_path):
    path = tmp_path / "old.db"
    old_local_file(path).dispose()
    api = Api(create_app(path, now=lambda: NOW, verifier=verifier()))
    org = api.get("/organizations/1")
    assert (org["name"], org["created_by_name"]) == ("Kept Ltd", "Sample data")
    assert [c["name"] for c in org["contacts"]] == ["Kept Person"]
    assert len(api.get("/organizations")) == 1  # not seeded over
    assert schema_differences(api.app.state.engine) == []


def test_upgrading_twice_changes_nothing(tmp_path, empty_database):
    path = tmp_path / "again.db"
    shutil.copy(empty_database, path)
    engine = db.make_engine(db.sqlite_url(path))
    assert migrate.upgrade(engine) is False
    with engine.connect() as conn:
        assert conn.execute(select(db.people)).all() == []
    assert inspect(engine).has_table("alembic_version")


@pytest.fixture(scope="module")
def postgres_sql() -> str:
    """The SQL the migrations would run on Postgres, written out instead of run."""
    config = migrate.alembic_config()
    config.set_main_option("sqlalchemy.url", "postgresql://")
    config.output_buffer = io.StringIO()
    command.upgrade(config, "head", sql=True)
    return config.output_buffer.getvalue()


def test_R_AUTH_5_every_table_is_locked_against_supabases_own_web_access(postgres_sql):
    for table in [*db.metadata.tables, "alembic_version"]:
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" in postgres_sql


def test_R_DATA_2_money_is_a_64_bit_number_in_postgres(postgres_sql):
    assert "ALTER TABLE deals ALTER COLUMN value_cents TYPE BIGINT" in postgres_sql
    assert isinstance(db.deals.c.value_cents.type, BigInteger)
