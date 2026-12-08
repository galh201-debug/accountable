from datetime import date

from fastapi import APIRouter
from sqlalchemy import select

from .. import db, queries, rules
from ..deps import Conn, Today

router = APIRouter(tags=["dashboard"])
d, a = db.deals, db.activities

RECENT_LIMIT = 10


def last_12_months(today: date) -> list[str]:
    """'YYYY-MM' for the 12 months ending with the current one, oldest first."""
    months = []
    year, month = today.year, today.month
    for _ in range(12):
        months.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            year, month = year - 1, 12
    return months[::-1]


def won_by_month(deals, today: date) -> list[dict]:
    """How many deals were won, and their value, in each of the last 12 months."""
    values_won = {month: [] for month in last_12_months(today)}
    for deal in deals:
        if deal.stage == "Won" and deal.close_date and deal.close_date[:7] in values_won:
            values_won[deal.close_date[:7]].append(deal.value_cents)
    return [{"month": m, "deals_won": len(v), "revenue_cents": sum(v)} for m, v in values_won.items()]


def _expected_revenue(deals) -> int:
    return sum(rules.expected_revenue_cents(x.value_cents, x.probability) for x in deals)


def funnel(deals) -> list[dict]:
    """Value of the deals that reach each stage.

    A deal in Negotiation counts toward New, Qualified, Proposal and Negotiation.
    A Won deal reached all five. A Lost deal is left out, since we don't record how far it got.
    """
    path = ["New", "Qualified", "Proposal", "Negotiation", "Won"]
    result = []
    for index, stage in enumerate(path):
        reaching = [x for x in deals if x.stage in path and path.index(x.stage) >= index]
        result.append({"stage": stage, "count": len(reaching), "value_cents": sum(x.value_cents for x in reaching)})
    return result


@router.get("/dashboard")
def get_dashboard(conn: Conn, today: Today):
    deals = conn.execute(select(d)).all()

    open_deals = [x for x in deals if rules.is_open(x.stage)]
    pipeline = []
    for stage in rules.OPEN_STAGES:
        in_stage = [x for x in open_deals if x.stage == stage]
        pipeline.append(
            {
                "stage": stage,
                "count": len(in_stage),
                "value_cents": sum(x.value_cents for x in in_stage),
                "expected_revenue_cents": _expected_revenue(in_stage),
            }
        )

    follow_up_rows = conn.execute(
        queries.activities_query()
        .where(a.c.kind == "manual", a.c.follow_up_date.is_not(None), a.c.done.is_(False))
        .order_by(a.c.follow_up_date, a.c.id)
    ).all()
    follow_ups = [queries.activity_json(r) for r in follow_up_rows]
    recent = conn.execute(
        queries.activities_query().order_by(a.c.occurred_at.desc(), a.c.id.desc()).limit(RECENT_LIMIT)
    ).all()

    won = won_by_month(deals, today)
    won_this_month = won[-1]
    return {
        "tiles": {
            "revenue_won_month_cents": won_this_month["revenue_cents"],
            "deals_won_month": won_this_month["deals_won"],
            "open_pipeline_cents": sum(x.value_cents for x in open_deals),
            "expected_revenue_cents": _expected_revenue(open_deals),
            "open_deal_count": len(open_deals),
        },
        "won_by_month": won,
        "pipeline": pipeline,
        "funnel": funnel(deals),
        "follow_ups": {
            "overdue": [f for f in follow_ups if f["follow_up_date"] < today.isoformat()],
            "upcoming": [f for f in follow_ups if f["follow_up_date"] >= today.isoformat()],
        },
        "recent_activity": [queries.activity_json(r) for r in recent],
    }
