"""The look-up tools the model may call. Each one runs the same function as the app's GET route (R-COP-13).

There is no delete tool, and nothing here reaches outside Accountable (R-COP-6, R-COP-14).
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.engine import Engine

from ..auth import User
from ..routers import contacts, dashboard, deals, organizations, pipeline, search
from ..schemas import Stage, Status

MAX_ROWS = 50
MAX_TEXT = 500


@dataclass(frozen=True)
class Context:
    """Who is asking and when. Each tool opens its own short transaction on the engine."""

    engine: Engine
    now: datetime
    user: User

    @property
    def today(self) -> date:
        return self.now.date()


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NoArgs(Args):
    pass


class SearchArgs(Args):
    text: str = Field(min_length=1, description="Part of a name, in any case")


class DealFilter(Args):
    stage: Stage | None = None
    close_date_from: date | None = Field(None, description="Only deals closing on or after this day, YYYY-MM-DD")
    close_date_to: date | None = Field(None, description="Only deals closing on or before this day, YYYY-MM-DD")
    open_only: bool = Field(False, description="Leave out Won and Lost deals")


class ContactFilter(Args):
    status: Status | None = None


class DealId(Args):
    deal_id: int


class OrganizationId(Args):
    organization_id: int


class ContactId(Args):
    contact_id: int


@dataclass(frozen=True)
class LookUp:
    name: str
    description: str
    args: type[Args]
    words: Callable[[Any], str]  # the step as it starts, from the arguments
    run: Callable[[Context, Any], Any]
    done_words: Callable[[Any], str] = lambda _result: ""


def _with_conn(ctx: Context, read: Callable) -> Any:
    with ctx.engine.begin() as conn:
        return read(conn)


def _search(ctx: Context, args: SearchArgs) -> dict:
    return _with_conn(ctx, lambda conn: search.search(conn, args.text))


def _list_deals(ctx: Context, args: DealFilter) -> list[dict]:
    rows = _with_conn(ctx, lambda conn: deals.list_deals(conn, ctx.today))
    return [row for row in rows if _deal_matches(row, args)]


def _deal_matches(deal: dict, args: DealFilter) -> bool:
    if args.stage and deal["stage"] != args.stage:
        return False
    if args.open_only and deal["stage"] in ("Won", "Lost"):
        return False
    close = deal["close_date"]
    if args.close_date_from and (close is None or close < args.close_date_from.isoformat()):
        return False
    return not (args.close_date_to and (close is None or close > args.close_date_to.isoformat()))


def _found(result: dict) -> str:
    count = sum(len(rows) for rows in result.values())
    return f"Found {count} match{'' if count == 1 else 'es'}"


LOOK_UPS = [
    LookUp(
        "search_records",
        "Find organizations, contacts and deals whose name contains the text. Returns every kind of match.",
        SearchArgs,
        lambda a: f"Searching records for “{a.text}”",
        _search,
        _found,
    ),
    LookUp(
        "list_deals",
        "List deals, optionally by stage, close date range or open only.",
        DealFilter,
        lambda _a: "Reading the deals",
        _list_deals,
        lambda rows: f"Read {len(rows)} deal{'' if len(rows) == 1 else 's'}",
    ),
    LookUp(
        "get_deal",
        "Read one deal in full, with its timeline of activities and stage changes.",
        DealId,
        lambda _a: "Reading a deal",
        lambda ctx, a: _with_conn(ctx, lambda conn: deals.get_deal(a.deal_id, conn, ctx.today)),
        lambda deal: f"Read deal {deal['name']}",
    ),
    LookUp(
        "list_organizations",
        "List every organization with its number of contacts and deals.",
        NoArgs,
        lambda _a: "Reading the organizations",
        lambda ctx, _a: _with_conn(ctx, organizations.list_organizations),
    ),
    LookUp(
        "get_organization",
        "Read one organization in full, with its contacts and deals.",
        OrganizationId,
        lambda _a: "Reading an organization",
        lambda ctx, a: _with_conn(ctx, lambda conn: organizations.get_organization(a.organization_id, conn, ctx.today)),
        lambda org: f"Read organization {org['name']}",
    ),
    LookUp(
        "list_contacts",
        "List contacts, optionally only those with one status.",
        ContactFilter,
        lambda _a: "Reading the contacts",
        lambda ctx, a: _with_conn(ctx, lambda conn: contacts.list_contacts(conn, a.status)),
    ),
    LookUp(
        "get_contact",
        "Read one contact in full, with their deals and timeline.",
        ContactId,
        lambda _a: "Reading a contact",
        lambda ctx, a: _with_conn(ctx, lambda conn: contacts.get_contact(a.contact_id, conn, ctx.today)),
        lambda contact: f"Read contact {contact['name']}",
    ),
    LookUp(
        "get_pipeline",
        "Read the pipeline board: deals by stage, with totals for each stage and for open deals.",
        NoArgs,
        lambda _a: "Reading the pipeline",
        lambda ctx, _a: _with_conn(ctx, lambda conn: pipeline.get_pipeline(conn, ctx.today)),
    ),
    LookUp(
        "get_dashboard",
        "Read the dashboard: revenue won, open pipeline, expected revenue, follow-ups and recent activity.",
        NoArgs,
        lambda _a: "Reading the dashboard figures",
        lambda ctx, _a: _with_conn(ctx, lambda conn: dashboard.get_dashboard(conn, ctx.today)),
    ),
]
LOOK_UPS_BY_NAME = {tool.name: tool for tool in LOOK_UPS}


def shorten(value: Any, *, top: bool = True) -> Any:
    """R-COP-27: lists to 50 rows with how many there are in all, text to 500 characters."""
    if isinstance(value, list):
        rows = [shorten(item, top=False) for item in value[:MAX_ROWS]]
        return {"total": len(value), "rows": rows} if top or len(value) > MAX_ROWS else rows
    if isinstance(value, dict):
        return {key: shorten(item, top=False) for key, item in value.items()}
    if isinstance(value, str) and len(value) > MAX_TEXT:
        return value[:MAX_TEXT] + "…"
    return value


def schema(name: str, description: str, args: type[BaseModel]) -> dict:
    """A tool as OpenRouter's chat completions want it."""
    parameters = args.model_json_schema()
    parameters.pop("title", None)
    return {"type": "function", "function": {"name": name, "description": description, "parameters": parameters}}
