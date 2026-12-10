"""All business rules in one place.

Stage probabilities, lateness, expected revenue, card order and the stage-change
timeline entry. Every code path (create, edit, drag) goes through these.
"""

from datetime import date, datetime

from sqlalchemy import insert, select, update
from sqlalchemy.engine import Connection

from . import db

STAGES = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
OPEN_STAGES = ["New", "Qualified", "Proposal", "Negotiation"]
STAGE_PROBABILITY = {"New": 5, "Qualified": 20, "Proposal": 40, "Negotiation": 70, "Won": 100, "Lost": 0}
CONTACT_STATUSES = ["lead", "qualified", "customer"]
ACTIVITY_TYPES = ["note", "call", "email"]

POSITION_STEP = 1000.0
MIN_GAP = 0.001  # when two neighbours get closer than this, the column is renumbered


def is_open(stage: str) -> bool:
    return stage not in ("Won", "Lost")


def is_late(stage: str, close_date: str | None, today: date) -> bool:
    """A deal is late when it is open and its close date is before today."""
    return is_open(stage) and close_date is not None and date.fromisoformat(close_date) < today


def expected_revenue_cents(value_cents: int, probability: int) -> int:
    """Value times probability, in whole cents."""
    return round(value_cents * probability / 100)


def default_probability(stage: str) -> int:
    return STAGE_PROBABILITY[stage]


def stage_change_text(old: str, new: str) -> str:
    return f"Moved from {old} to {new}"


def close_date_for_stage(stage: str, close_date: str | None, today: date) -> str | None:
    """A deal that is won closed today at the latest: a missing or future date becomes today."""
    if stage == "Won" and (close_date is None or date.fromisoformat(close_date) > today):
        return today.isoformat()
    return close_date


def now_iso(now: datetime) -> str:
    return now.replace(microsecond=0).isoformat()


def place_between(prev: float | None, nxt: float | None) -> float:
    """A position between two neighbours (None means the edge of the column)."""
    if prev is None:
        return POSITION_STEP if nxt is None else nxt - POSITION_STEP
    if nxt is None:
        return prev + POSITION_STEP
    return (prev + nxt) / 2


def needs_renumber(prev: float | None, new: float, nxt: float | None) -> bool:
    return (prev is not None and new - prev < MIN_GAP) or (nxt is not None and nxt - new < MIN_GAP)


def next_position(conn: Connection, stage: str) -> float:
    """The position at the bottom of a column."""
    last = conn.execute(
        select(db.deals.c.position).where(db.deals.c.stage == stage).order_by(db.deals.c.position.desc()).limit(1)
    ).scalar()
    return place_between(last, None)


def position_for_drop(conn: Connection, deal_id: int, stage: str, before_id: int | None) -> float:
    """Where to put a deal dropped into `stage` just above `before_id` (or at the bottom).

    Renumbers the whole column when neighbours have run out of room.
    """
    column = conn.execute(
        select(db.deals.c.id, db.deals.c.position)
        .where(db.deals.c.stage == stage, db.deals.c.id != deal_id)
        .order_by(db.deals.c.position, db.deals.c.id)
    ).all()
    ids = [row.id for row in column]
    index = ids.index(before_id) if before_id in ids else len(ids)
    prev = column[index - 1].position if index > 0 else None
    nxt = column[index].position if index < len(column) else None
    new = place_between(prev, nxt)
    if needs_renumber(prev, new, nxt):
        ids.insert(index, deal_id)
        for i, other in enumerate(ids):
            if other != deal_id:
                conn.execute(update(db.deals).where(db.deals.c.id == other).values(position=(i + 1) * POSITION_STEP))
        return (index + 1) * POSITION_STEP
    return new


def add_stage_change_entry(conn: Connection, deal, old: str, new: str, now: datetime, user_id: str) -> None:
    """The automatic timeline entry for a stage change, linked to the deal and its main contact."""
    stamp = now_iso(now)
    conn.execute(
        insert(db.activities).values(
            created_at=stamp,
            updated_at=stamp,
            created_by=user_id,
            updated_by=user_id,
            type="note",
            kind="stage_change",
            deal_id=deal.id,
            contact_id=deal.contact_id,
            description=stage_change_text(old, new),
            occurred_at=stamp,
            done=False,
        )
    )
