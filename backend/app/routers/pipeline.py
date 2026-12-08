from fastapi import APIRouter

from .. import db, queries, rules
from ..deps import Conn, Today

router = APIRouter(tags=["pipeline"])
d = db.deals


def _totals(deals: list[dict]) -> dict[str, int]:
    return {
        "count": len(deals),
        "value_cents": sum(x["value_cents"] for x in deals),
        "expected_revenue_cents": sum(x["expected_revenue_cents"] for x in deals),
    }


def board(conn, today) -> dict:
    """Deals grouped by stage, in order, with column totals. Board totals count open deals only."""
    rows = conn.execute(queries.deals_query().order_by(d.c.position, d.c.id)).all()
    columns = {stage: [] for stage in rules.STAGES}
    for row in rows:
        columns[row.stage].append(queries.deal_json(row, today))
    stages = [{"stage": stage, **_totals(deals), "deals": deals} for stage, deals in columns.items()]
    open_deals = [deal for stage in rules.OPEN_STAGES for deal in columns[stage]]
    return {"stages": stages, "totals": _totals(open_deals)}


@router.get("/pipeline")
def get_pipeline(conn: Conn, today: Today):
    return board(conn, today)
