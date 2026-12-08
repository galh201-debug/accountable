from datetime import datetime

from fastapi import APIRouter, Depends, Request
from sqlalchemy import delete, func, insert, select, update

from .. import db, queries, rules
from ..deps import get_conn, get_now, get_today
from ..schemas import ApiError, OrganizationIn, OrganizationPatch

router = APIRouter(prefix="/organizations", tags=["organizations"])
o, c, d = db.organizations, db.contacts, db.deals


def _with_counts(conn, row):
    return queries.organization_json(
        row, queries.count(conn, c, c.c.organization_id == row.id), queries.count(conn, d, d.c.organization_id == row.id)
    )


@router.get("")
def list_organizations(conn=Depends(get_conn, scope="function")):
    contact_counts = dict(conn.execute(select(c.c.organization_id, func.count()).group_by(c.c.organization_id)).all())
    deal_counts = dict(conn.execute(select(d.c.organization_id, func.count()).group_by(d.c.organization_id)).all())
    rows = conn.execute(select(o).order_by(o.c.name)).all()
    return [queries.organization_json(r, contact_counts.get(r.id, 0), deal_counts.get(r.id, 0)) for r in rows]


@router.post("", status_code=201)
def create_organization(body: OrganizationIn, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    stamp = rules.now_iso(now)
    new_id = conn.execute(
        insert(o).values(**body.model_dump(), created_at=stamp, updated_at=stamp)
    ).inserted_primary_key[0]
    return _with_counts(conn, queries.get_row(conn, o, new_id, "Organization"))


@router.get("/{org_id}")
def get_organization(org_id: int, conn=Depends(get_conn, scope="function"), today=Depends(get_today)):
    row = queries.get_row(conn, o, org_id, "Organization")
    contacts = conn.execute(queries.contacts_query().where(c.c.organization_id == org_id).order_by(c.c.name)).all()
    deals = conn.execute(queries.deals_query().where(d.c.organization_id == org_id).order_by(d.c.name)).all()
    result = _with_counts(conn, row)
    result["contacts"] = [queries.contact_json(r) for r in contacts]
    result["deals"] = [queries.deal_json(r, today) for r in deals]
    return result


@router.patch("/{org_id}")
def update_organization(org_id: int, body: OrganizationPatch, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    queries.get_row(conn, o, org_id, "Organization")
    changes = body.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is None:
        raise ApiError(422, "Name is required", {"name": "Required"})
    if changes:
        conn.execute(update(o).where(o.c.id == org_id).values(**changes, updated_at=rules.now_iso(now)))
    return _with_counts(conn, queries.get_row(conn, o, org_id, "Organization"))


@router.get("/{org_id}/delete-impact")
def organization_delete_impact(org_id: int, conn=Depends(get_conn, scope="function")):
    queries.get_row(conn, o, org_id, "Organization")
    return {
        "contacts": queries.count(conn, c, c.c.organization_id == org_id),
        "deals": queries.count(conn, d, d.c.organization_id == org_id),
    }


@router.delete("/{org_id}", status_code=204)
def delete_organization(org_id: int, conn=Depends(get_conn, scope="function")):
    """R-DATA-4: its contacts and deals are kept and unlinked (foreign key ON DELETE SET NULL)."""
    queries.get_row(conn, o, org_id, "Organization")
    conn.execute(delete(o).where(o.c.id == org_id))
