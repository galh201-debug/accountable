from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import delete, insert, update

from .. import db, queries, rules
from ..deps import get_conn, get_now, get_today
from ..schemas import ApiError, DealIn, DealPatch, MoveIn

router = APIRouter(prefix="/deals", tags=["deals"])
o, c, d, a = db.organizations, db.contacts, db.deals, db.activities


def one_deal(conn, deal_id: int, today) -> dict:
    row = conn.execute(queries.deals_query().where(d.c.id == deal_id)).first()
    if row is None:
        raise ApiError(404, "Deal not found")
    return queries.deal_json(row, today)


@router.get("")
def list_deals(conn=Depends(get_conn, scope="function"), today=Depends(get_today)):
    rows = conn.execute(queries.deals_query().order_by(d.c.name)).all()
    return [queries.deal_json(r, today) for r in rows]


@router.post("", status_code=201)
def create_deal(body: DealIn, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    queries.check_exists(conn, o, body.organization_id, "organization_id", "Organization")
    queries.check_exists(conn, c, body.contact_id, "contact_id", "Contact")
    today = now.date()
    values = body.model_dump()
    # R-REC-2: a new deal starts with its stage's probability unless one was given.
    if values["probability"] is None:
        values["probability"] = rules.default_probability(body.stage)
    close = values["close_date"].isoformat() if values["close_date"] else None
    values["close_date"] = rules.close_date_for_stage(body.stage, close, today)
    stamp = rules.now_iso(now)
    new_id = conn.execute(
        insert(d).values(**values, position=rules.next_position(conn, body.stage), created_at=stamp, updated_at=stamp)
    ).inserted_primary_key[0]
    return one_deal(conn, new_id, today)


@router.get("/{deal_id}")
def get_deal(deal_id: int, conn=Depends(get_conn, scope="function"), today=Depends(get_today)):
    result = one_deal(conn, deal_id, today)
    result["timeline"] = queries.timeline(conn, deal_id=deal_id)
    return result


@router.patch("/{deal_id}")
def update_deal(deal_id: int, body: DealPatch, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    deal = queries.get_row(conn, d, deal_id, "Deal")
    today = now.date()
    changes = body.model_dump(exclude_unset=True)
    for required in ("name", "stage", "value_cents"):
        if required in changes and changes[required] is None:
            raise ApiError(422, "A required field is empty", {required: "Required"})
    queries.check_exists(conn, o, changes.get("organization_id"), "organization_id", "Organization")
    queries.check_exists(conn, c, changes.get("contact_id"), "contact_id", "Contact")
    if "close_date" in changes and changes["close_date"] is not None:
        changes["close_date"] = changes["close_date"].isoformat()

    old_stage, new_stage = deal.stage, changes.get("stage", deal.stage)
    stage_changed = new_stage != old_stage
    if stage_changed:
        # R-REC-2: a stage change takes the new stage's probability, whatever the form sent.
        changes["probability"] = rules.default_probability(new_stage)
        changes["position"] = rules.next_position(conn, new_stage)
    if stage_changed or "close_date" in changes:
        # A Won deal never closes in the future, whether the stage or only the date was edited.
        changes["close_date"] = rules.close_date_for_stage(new_stage, changes.get("close_date", deal.close_date), today)

    if changes:
        conn.execute(update(d).where(d.c.id == deal_id).values(**changes, updated_at=rules.now_iso(now)))
    if stage_changed:
        updated = queries.get_row(conn, d, deal_id, "Deal")
        rules.add_stage_change_entry(conn, updated, old_stage, new_stage, now)
    return one_deal(conn, deal_id, today)


@router.get("/{deal_id}/delete-impact")
def deal_delete_impact(deal_id: int, conn=Depends(get_conn, scope="function")):
    queries.get_row(conn, d, deal_id, "Deal")
    return {"activities": queries.count(conn, a, a.c.deal_id == deal_id)}


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn=Depends(get_conn, scope="function")):
    """R-DATA-5: its activities are deleted with it (foreign key ON DELETE CASCADE)."""
    queries.get_row(conn, d, deal_id, "Deal")
    conn.execute(delete(d).where(d.c.id == deal_id))


@router.post("/{deal_id}/move")
def move_deal(deal_id: int, body: MoveIn, conn=Depends(get_conn, scope="function"), now: datetime = Depends(get_now)):
    """Change a deal's stage and place. Returns the updated board."""
    from .pipeline import board

    deal = queries.get_row(conn, d, deal_id, "Deal")
    today = now.date()
    if body.before_id is not None:
        before = conn.execute(d.select().where(d.c.id == body.before_id)).first()
        if before is None or before.stage != body.stage or before.id == deal_id:
            raise ApiError(422, "Drop position is not in that column", {"before_id": "Not a card in that column"})
    values = {"position": rules.position_for_drop(conn, deal_id, body.stage, body.before_id)}
    if body.stage != deal.stage:
        values["stage"] = body.stage
        values["probability"] = rules.default_probability(body.stage)
        values["close_date"] = rules.close_date_for_stage(body.stage, deal.close_date, today)
    conn.execute(update(d).where(d.c.id == deal_id).values(**values, updated_at=rules.now_iso(now)))
    if body.stage != deal.stage:
        rules.add_stage_change_entry(conn, deal, deal.stage, body.stage, now)
    return board(conn, today)
