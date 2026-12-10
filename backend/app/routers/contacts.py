from fastapi import APIRouter
from sqlalchemy import delete, update

from .. import db, queries, rules
from ..auth import CurrentUser
from ..deps import Conn, Now, Today
from ..schemas import ApiError, ContactIn, ContactPatch

router = APIRouter(prefix="/contacts", tags=["contacts"])
o, c, d, a = db.organizations, db.contacts, db.deals, db.activities


def _one(conn, contact_id: int) -> dict:
    row = conn.execute(queries.contacts_query().where(c.c.id == contact_id)).first()
    return queries.contact_json(row)


@router.get("")
def list_contacts(conn: Conn, status: str | None = None):
    if status is not None and status not in rules.CONTACT_STATUSES:
        raise ApiError(422, "Unknown status", {"status": f"Must be one of: {', '.join(rules.CONTACT_STATUSES)}"})
    query = queries.contacts_query().order_by(c.c.name)
    if status:
        query = query.where(c.c.status == status)
    return [queries.contact_json(r) for r in conn.execute(query).all()]


@router.post("", status_code=201)
def create_contact(body: ContactIn, conn: Conn, now: Now, user: CurrentUser):
    queries.check_exists(conn, o, body.organization_id, "organization_id", "Organization")
    stamp = rules.now_iso(now)
    new_id = db.insert_row(
        conn, c, **body.model_dump(), created_at=stamp, updated_at=stamp, created_by=user.id, updated_by=user.id
    )
    return _one(conn, new_id)


@router.get("/{contact_id}")
def get_contact(contact_id: int, conn: Conn, today: Today):
    queries.get_row(conn, c, contact_id, "Contact")
    result = _one(conn, contact_id)
    deals = conn.execute(queries.deals_query().where(d.c.contact_id == contact_id).order_by(d.c.name)).all()
    result["deals"] = [queries.deal_json(r, today) for r in deals]
    result["timeline"] = queries.timeline(conn, contact_id=contact_id)
    return result


@router.patch("/{contact_id}")
def update_contact(contact_id: int, body: ContactPatch, conn: Conn, now: Now, user: CurrentUser):
    queries.get_row(conn, c, contact_id, "Contact")
    changes = body.model_dump(exclude_unset=True)
    for required in ("name", "status"):
        if required in changes and changes[required] is None:
            raise ApiError(422, f"{required.capitalize()} is required", {required: "Required"})
    queries.check_exists(conn, o, changes.get("organization_id"), "organization_id", "Organization")
    if changes:
        stamp = {"updated_at": rules.now_iso(now), "updated_by": user.id}
        conn.execute(update(c).where(c.c.id == contact_id).values(**changes, **stamp))
    return _one(conn, contact_id)


@router.get("/{contact_id}/delete-impact")
def contact_delete_impact(contact_id: int, conn: Conn):
    queries.get_row(conn, c, contact_id, "Contact")
    return {
        "activities": queries.count(conn, a, a.c.contact_id == contact_id, a.c.kind != "stage_change"),
        "deals_cleared": queries.count(conn, d, d.c.contact_id == contact_id),
    }


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn):
    """R-DATA-5 and R-DATA-6: its activities go, its deals stay with no main contact (foreign keys)."""
    queries.get_row(conn, c, contact_id, "Contact")
    # Stage-change entries belong to the deal's history: keep them, just unlink the contact.
    conn.execute(update(a).where(a.c.contact_id == contact_id, a.c.kind == "stage_change").values(contact_id=None))
    conn.execute(delete(c).where(c.c.id == contact_id))
