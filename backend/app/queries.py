"""Shared reads: database rows shaped into the JSON the API returns."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from . import db, rules
from .schemas import ApiError

o, c, d, a = db.organizations, db.contacts, db.deals, db.activities


def get_row(conn: Connection, table, row_id: int, label: str):
    row = conn.execute(select(table).where(table.c.id == row_id)).first()
    if row is None:
        raise ApiError(404, f"{label} not found")
    return row


def check_exists(conn: Connection, table, row_id: int | None, field: str, label: str) -> None:
    if row_id is None:
        return
    if conn.execute(select(table.c.id).where(table.c.id == row_id)).first() is None:
        raise ApiError(422, f"{label} does not exist", {field: f"{label} does not exist"})


def organization_json(row, contact_count: int, deal_count: int) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "website": row.website,
        "industry": row.industry,
        "notes": row.notes,
        "contact_count": contact_count,
        "deal_count": deal_count,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def contact_json(row) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "email": row.email,
        "phone": row.phone,
        "job_title": row.job_title,
        "status": row.status,
        "organization_id": row.organization_id,
        "organization_name": row.organization_name,
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def contacts_query():
    return select(c, o.c.name.label("organization_name")).select_from(c.outerjoin(o, c.c.organization_id == o.c.id))


def deal_json(row, today: date) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "organization_id": row.organization_id,
        "organization_name": row.organization_name,
        "contact_id": row.contact_id,
        "contact_name": row.contact_name,
        "stage": row.stage,
        "value_cents": row.value_cents,
        "probability": row.probability,
        "expected_revenue_cents": rules.expected_revenue_cents(row.value_cents, row.probability),
        "close_date": row.close_date,
        "position": row.position,
        "late": rules.is_late(row.stage, row.close_date, today),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def deals_query():
    return select(d, o.c.name.label("organization_name"), c.c.name.label("contact_name")).select_from(
        d.outerjoin(o, d.c.organization_id == o.c.id).outerjoin(c, d.c.contact_id == c.c.id)
    )


def activity_json(row) -> dict:
    return {
        "id": row.id,
        "type": row.type,
        "kind": row.kind,
        "contact_id": row.contact_id,
        "contact_name": row.contact_name,
        "deal_id": row.deal_id,
        "deal_name": row.deal_name,
        "description": row.description,
        "occurred_at": row.occurred_at,
        "follow_up_date": row.follow_up_date,
        "done": bool(row.done),
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


def activities_query():
    return select(a, c.c.name.label("contact_name"), d.c.name.label("deal_name")).select_from(
        a.outerjoin(c, a.c.contact_id == c.c.id).outerjoin(d, a.c.deal_id == d.c.id)
    )


def timeline(conn: Connection, *, contact_id: int | None = None, deal_id: int | None = None) -> list[dict]:
    """Activities and stage-change entries for one record, newest first."""
    query = activities_query()
    query = query.where(a.c.contact_id == contact_id) if contact_id is not None else query.where(a.c.deal_id == deal_id)
    rows = conn.execute(query.order_by(a.c.occurred_at.desc(), a.c.id.desc())).all()
    return [activity_json(r) for r in rows]


def count(conn: Connection, table, *conditions) -> int:
    return conn.execute(select(func.count()).select_from(table).where(*conditions)).scalar_one()
