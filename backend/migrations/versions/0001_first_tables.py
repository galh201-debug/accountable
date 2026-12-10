"""The tables as they were before sign-in."""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _base_columns() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.String, nullable=False),
        sa.Column("updated_at", sa.String, nullable=False),
    ]


def _link(name: str, target: str, ondelete: str) -> sa.Column:
    return sa.Column(name, sa.Integer, sa.ForeignKey(f"{target}.id", ondelete=ondelete))


def upgrade() -> None:
    op.create_table(
        "organizations",
        *_base_columns(),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("website", sa.String),
        sa.Column("industry", sa.String),
        sa.Column("notes", sa.Text),
    )
    op.create_table(
        "contacts",
        *_base_columns(),
        sa.Column("name", sa.String, nullable=False),
        sa.Column("email", sa.String),
        sa.Column("phone", sa.String),
        sa.Column("job_title", sa.String),
        sa.Column("status", sa.String, nullable=False),
        _link("organization_id", "organizations", "SET NULL"),
    )
    op.create_table(
        "deals",
        *_base_columns(),
        sa.Column("name", sa.String, nullable=False),
        _link("organization_id", "organizations", "SET NULL"),
        _link("contact_id", "contacts", "SET NULL"),
        sa.Column("stage", sa.String, nullable=False),
        sa.Column("value_cents", sa.Integer, nullable=False),
        sa.Column("probability", sa.Integer, nullable=False),
        sa.Column("close_date", sa.String),
        sa.Column("position", sa.Float, nullable=False),
    )
    op.create_table(
        "activities",
        *_base_columns(),
        sa.Column("type", sa.String, nullable=False),
        _link("contact_id", "contacts", "CASCADE"),
        _link("deal_id", "deals", "CASCADE"),
        sa.Column("description", sa.Text),
        sa.Column("occurred_at", sa.String, nullable=False),
        sa.Column("follow_up_date", sa.String),
        sa.Column("done", sa.Boolean, nullable=False),
        sa.Column("kind", sa.String, nullable=False),
        sa.CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="activity_has_parent"),
    )
