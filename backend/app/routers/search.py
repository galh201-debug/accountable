"""Find organizations, contacts and deals by part of their name, in any case."""

from fastapi import APIRouter
from sqlalchemy import Table, func, select
from sqlalchemy.engine import Connection

from .. import db
from ..deps import Conn

router = APIRouter(tags=["search"])

LIMIT = 8
SEARCHED = {"organizations": db.organizations, "contacts": db.contacts, "deals": db.deals}


def _matches(conn: Connection, table: Table, text: str) -> list[dict]:
    # autoescape: a typed % or _ is looked for as it is, not as a wildcard.
    name = func.lower(table.c.name)
    query = select(table.c.id, table.c.name).where(name.contains(text.lower(), autoescape=True))
    rows = conn.execute(query.order_by(name, table.c.id).limit(LIMIT))
    return [{"id": row.id, "name": row.name} for row in rows]


@router.get("/search")
def search(conn: Conn, q: str = ""):
    text = q.strip()
    return {kind: _matches(conn, table, text) if text else [] for kind, table in SEARCHED.items()}
