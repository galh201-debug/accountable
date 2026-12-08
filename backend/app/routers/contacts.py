from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import delete, insert, update

from .. import db, queries, rules
from ..deps import get_conn, get_now, get_today
from ..schemas import ApiError, ContactIn, ContactPatch

router = APIRouter(prefix="/contacts", tags=["contacts"])
o, c, d, a = db.organizations, db.contacts, db.deals, db.activities


def _one(conn, contact_id: int) -> dict:
    row = conn.execute(queries.contacts_query().where(c.c.id == contact_id)).first()
    return queries.contact_json(row)


@router.get("")
def list_contacts(status: str | None = None, conn=Depends(get_conn, scope="function")):
    if status is not None and status not in rules.CONTACT_STATUSES:
        raise ApiError(422, "Unknown status", {"status": f"Must be one of: {', '.join(rules.CONTACT_STATUSES)}"})
    query = queries.contacts_query().order_by(c.c.name)
    if status:
        query = query.where(c.c.status == status)
    return [queries.contact_json(r) for r in conn.execute(query).all()]


@router.post("", status_code=201)
def create_contact(body: ContactIn, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    queries.check_exists(conn, o, body.organization_id, "organization_id", "Organization")
    stamp = rules.now_iso(now)
    new_id = conn.execute(insert(c).values(**body.model_dump(), created_at=stamp, updated_at=stamp)).inserted_primary_key[0]
    return _one(conn, new_id)


@router.get("/{contact_id}")
def get_contact(contact_id: int, conn=Depends(get_conn, scope="function"), today=Depends(get_today)):
    queries.get_row(conn, c, contact_id, "Contact")
    result = _one(conn, contact_id)
    deals = conn.execute(queries.deals_query().where(d.c.contact_id == contact_id).order_by(d.c.name)).all()
    result["deals"] = [queries.deal_json(r, today) for r in deals]
    result["timeline"] = queries.timeline(conn, contact_id=contact_id)
    return result


@router.patch("/{contact_id}")
def update_contact(contact_id: int, body: ContactPatch, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    queries.get_row(conn, c, contact_id, "Contact")
    changes = body.model_dump(exclude_unset=True)
    for required in ("name", "status"):
        if required in changes and changes[required] is None:
            raise ApiError(422, f"{required.capitalize()} is required", {required: "Required"})
    queries.check_exists(conn, o, changes.get("organization_id"), "organization_id", "Organization")
    if changes:
        conn.execute(update(c).where(c.c.id == contact_id).values(**changes, updated_at=rules.now_iso(now)))
    return _one(conn, contact_id)


@router.get("/{contact_id}/delete-impact")
def contact_delete_impact(contact_id: int, conn=Depends(get_conn, scope="function")):
    queries.get_row(conn, c, contact_id, "Contact")
    return {
        "activities": queries.count(conn, a, a.c.contact_id == contact_id, a.c.kind != "stage_change"),
        "deals_cleared": queries.count(conn, d, d.c.contact_id == contact_id),
    }


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn=Depends(get_conn, scope="function")):
    """R-DATA-5 and R-DATA-6: its activities go, its deals stay with no main contact (foreign keys)."""
    queries.get_row(conn, c, contact_id, "Contact")
    # Stage-change entries belong to the deal's history: keep them, just unlink the contact.
    conn.execute(
        update(a).where(a.c.contact_id == contact_id, a.c.kind == "stage_change").values(contact_id=None)
    )
    conn.execute(delete(c).where(c.c.id == contact_id))
