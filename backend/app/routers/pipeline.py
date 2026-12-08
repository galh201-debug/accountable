from fastapi import APIRouter, Depends

from .. import db, queries, rules
from ..deps import get_conn, get_today

router = APIRouter(tags=["pipeline"])
d = db.deals


def board(conn, today) -> dict:
    """Deals grouped by stage, in order, with column totals. Board totals count open deals only."""
    rows = conn.execute(queries.deals_query().order_by(d.c.position, d.c.id)).all()
    columns = {stage: [] for stage in rules.STAGES}
    for row in rows:
        columns[row.stage].append(queries.deal_json(row, today))
    stages = []
    for stage in rules.STAGES:
        deals = columns[stage]
        stages.append(
            {
                "stage": stage,
                "count": len(deals),
                "value_cents": sum(x["value_cents"] for x in deals),
                "expected_revenue_cents": sum(x["expected_revenue_cents"] for x in deals),
                "deals": deals,
            }
        )
    open_columns = [s for s in stages if rules.is_open(s["stage"])]
    totals = {
        "count": sum(s["count"] for s in open_columns),
        "value_cents": sum(s["value_cents"] for s in open_columns),
        "expected_revenue_cents": sum(s["expected_revenue_cents"] for s in open_columns),
    }
    return {"stages": stages, "totals": totals}


@router.get("/pipeline")
def get_pipeline(conn=Depends(get_conn, scope="function"), today=Depends(get_today)):
    return board(conn, today)
