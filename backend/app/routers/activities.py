from datetime import datetime

from fastapi import APIRouter
from sqlalchemy import delete, update

from .. import db, queries, rules
from ..auth import CurrentUser
from ..deps import Conn, Now
from ..schemas import ActivityIn, ActivityPatch, ApiError

router = APIRouter(prefix="/activities", tags=["activities"])
c, d, a = db.contacts, db.deals, db.activities

NEEDS_PARENT = "Choose a contact or a deal"


def _one(conn, activity_id: int) -> dict:
    row = conn.execute(queries.activities_query().where(a.c.id == activity_id)).first()
    return queries.activity_json(row)


def _manual(conn, activity_id: int):
    row = queries.get_row(conn, a, activity_id, "Activity")
    if row.kind == "stage_change":
        raise ApiError(409, "Stage changes are recorded automatically and can't be edited")
    return row


def _stamp(value: datetime | None, fallback: datetime) -> str:
    return rules.now_iso(value or fallback)


@router.post("", status_code=201)
def create_activity(body: ActivityIn, conn: Conn, now: Now, user: CurrentUser):
    if body.contact_id is None and body.deal_id is None:
        raise ApiError(422, NEEDS_PARENT, {"contact_id": NEEDS_PARENT})
    queries.check_exists(conn, c, body.contact_id, "contact_id", "Contact")
    queries.check_exists(conn, d, body.deal_id, "deal_id", "Deal")
    values = body.model_dump()
    values["occurred_at"] = _stamp(body.occurred_at, now)
    values["follow_up_date"] = body.follow_up_date.isoformat() if body.follow_up_date else None
    stamp = rules.now_iso(now)
    values.update(kind="manual", done=False, created_at=stamp, updated_at=stamp)
    new_id = db.insert_row(conn, a, **values, created_by=user.id, updated_by=user.id)
    return _one(conn, new_id)


@router.patch("/{activity_id}")
def update_activity(activity_id: int, body: ActivityPatch, conn: Conn, now: Now, user: CurrentUser):
    row = _manual(conn, activity_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("type", "x") is None:
        raise ApiError(422, "Type is required", {"type": "Required"})
    contact_id = changes.get("contact_id", row.contact_id)
    deal_id = changes.get("deal_id", row.deal_id)
    if contact_id is None and deal_id is None:
        raise ApiError(422, NEEDS_PARENT, {"contact_id": NEEDS_PARENT})
    queries.check_exists(conn, c, changes.get("contact_id"), "contact_id", "Contact")
    queries.check_exists(conn, d, changes.get("deal_id"), "deal_id", "Deal")
    if "occurred_at" in changes:
        changes["occurred_at"] = _stamp(changes["occurred_at"], now)
    if "follow_up_date" in changes:
        follow_up = changes["follow_up_date"]
        changes["follow_up_date"] = follow_up.isoformat() if follow_up else None
        if follow_up is None:
            changes["done"] = False
    if changes:
        stamp = {"updated_at": rules.now_iso(now), "updated_by": user.id}
        conn.execute(update(a).where(a.c.id == activity_id).values(**changes, **stamp))
    return _one(conn, activity_id)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn):
    _manual(conn, activity_id)
    conn.execute(delete(a).where(a.c.id == activity_id))


def _set_done(conn, activity_id: int, done: bool, now: datetime, user_id: str) -> dict:
    row = _manual(conn, activity_id)
    if row.follow_up_date is None:
        raise ApiError(409, "This activity has no follow-up")
    stamp = {"updated_at": rules.now_iso(now), "updated_by": user_id}
    conn.execute(update(a).where(a.c.id == activity_id).values(done=done, **stamp))
    return _one(conn, activity_id)


@router.post("/{activity_id}/done")
def mark_done(activity_id: int, conn: Conn, now: Now, user: CurrentUser):
    return _set_done(conn, activity_id, True, now, user.id)


@router.delete("/{activity_id}/done")
def undo_done(activity_id: int, conn: Conn, now: Now, user: CurrentUser):
    return _set_done(conn, activity_id, False, now, user.id)
