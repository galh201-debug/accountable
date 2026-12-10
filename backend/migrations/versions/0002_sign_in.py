"""People, who added and changed each record, 64-bit money, and locked tables in Postgres."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

RECORD_TABLES = ["organizations", "contacts", "deals", "activities"]


def upgrade() -> None:
    op.create_table(
        "people",
        sa.Column("id", sa.String, primary_key=True),
        sa.Column("email", sa.String, nullable=False),
        sa.Column("full_name", sa.String),
    )
    # No foreign keys: SQLite can only add one by rebuilding the table, which would fire the delete
    # rules on the rows that point at it. People are never deleted by the app.
    for table in RECORD_TABLES:
        op.add_column(table, sa.Column("created_by", sa.String))
        op.add_column(table, sa.Column("updated_by", sa.String))
    if op.get_context().dialect.name == "postgresql":
        op.alter_column("deals", "value_cents", type_=sa.BigInteger)
        _lock_tables()


def _lock_tables() -> None:
    """Row level security with no rules: Supabase's own web access to a table gets nothing.

    The app connects as the tables' owner, so it is unaffected. A new table needs the same.
    """
    for table in [*RECORD_TABLES, "people", "alembic_version"]:
        # The one piece of raw SQL: SQLAlchemy has no other way to say this.
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
