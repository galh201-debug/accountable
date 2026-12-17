"""The change tools (R-COP-5). None of them runs when the model calls it: each writes a change card from the
records as the API gives them (R-COP-10, R-COP-25), and the change runs only once a person confirms it,
through the same function as the app's own route (R-COP-12, R-COP-13).
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy.engine import Connection

from .. import db, queries, rules
from ..routers import activities, contacts, deals, organizations
from ..schemas import (
    ActivityIn,
    ActivityType,
    ApiError,
    ContactIn,
    ContactPatch,
    DealIn,
    DealPatch,
    OrganizationIn,
    OrganizationPatch,
    Stage,
    Status,
)
from .tools import Args, Context

o, c, d, a = db.organizations, db.contacts, db.deals, db.activities
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
EMPTY = "Empty"

# ---------- The arguments the model gives ----------

CLEAR = "Leave out fields that don't change. An empty string clears a field."


class NewOrganization(Args):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class OrganizationEdit(Args):
    organization_id: int
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class NewContact(Args):
    name: str
    status: Status
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None


class ContactEdit(Args):
    contact_id: int
    name: str | None = None
    status: Status | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None


DOLLARS = "The deal's value in US dollars, for example 12400 or 12400.50"


class NewDeal(Args):
    name: str
    stage: Stage
    value_dollars: float = Field(description=DOLLARS)
    organization_id: int | None = None
    contact_id: int | None = Field(None, description="The deal's main contact")
    probability: int | None = Field(None, description="Percent. Leave out to use the stage's usual one")
    close_date: date | None = None


class DealEdit(Args):
    deal_id: int
    name: str | None = None
    stage: Stage | None = None
    value_dollars: float | None = Field(None, description=DOLLARS)
    organization_id: int | None = None
    contact_id: int | None = Field(None, description="The deal's main contact")
    probability: int | None = None
    close_date: date | None = None


class DealMove(Args):
    deal_id: int
    stage: Stage


class NewActivity(Args):
    type: ActivityType
    description: str | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    follow_up_date: date | None = Field(None, description="A day to follow up, YYYY-MM-DD")


class FollowUp(Args):
    activity_id: int


def _body(args: Args, body: type[BaseModel], *, drop: str | None = None) -> Any:
    """The API's own request model for these arguments, checked the same way as a form."""
    values = args.model_dump(exclude_unset=True, exclude={drop} if drop else None)
    if "value_dollars" in values:
        dollars = values.pop("value_dollars")
        values["value_cents"] = None if dollars is None else round(dollars * 100)
    return body.model_validate(values)


# ---------- How values show on a card ----------

LABELS = {
    "name": "Name",
    "website": "Website",
    "industry": "Industry",
    "notes": "Notes",
    "email": "Email",
    "phone": "Phone",
    "job_title": "Job title",
    "status": "Status",
    "organization_id": "Organization",
    "contact_id": "Main contact",
    "deal_id": "Deal",
    "stage": "Stage",
    "value_cents": "Value",
    "probability": "Probability",
    "close_date": "Close date",
    "type": "Type",
    "description": "Description",
    "follow_up_date": "Follow-up date",
}
MONO = {"value_cents", "probability", "close_date", "follow_up_date"}
LINKS = {"organization_id": (o, "Organization"), "contact_id": (c, "Contact"), "deal_id": (d, "Deal")}


def money(cents: int) -> str:
    dollars, rest = divmod(cents, 100)
    return f"${dollars:,}{f'.{rest:02d}' if rest else ''} USD"


def day(value: str | date) -> str:
    parsed = value if isinstance(value, date) else date.fromisoformat(value[:10])
    return f"{parsed.day} {MONTHS[parsed.month - 1]} {parsed.year}"


def _show(conn: Connection, key: str, value: Any) -> str:
    """A value as a person reads it: names in place of ids (R-COP-10)."""
    if value is None or value == "":
        return EMPTY
    if key in LINKS:
        table, label = LINKS[key]
        return str(queries.get_row(conn, table, value, label).name)
    if key == "value_cents":
        return money(value)
    if key == "probability":
        return f"{value}%"
    if key in ("close_date", "follow_up_date"):
        return day(value)
    return str(value)


def _field(conn: Connection, key: str, old: Any, new: Any, *, is_new: bool = False) -> dict:
    return {
        "label": LABELS[key],
        "from": None if is_new else _show(conn, key, old),
        "to": _show(conn, key, new),
        "mono": key in MONO,
    }


def _check_links(conn: Connection, values: dict) -> None:
    for key, (table, label) in LINKS.items():
        queries.check_exists(conn, table, values.get(key), key, label)


def _new_fields(conn: Connection, values: dict) -> list[dict]:
    _check_links(conn, values)
    return [_field(conn, key, None, values[key], is_new=True) for key in LABELS if values.get(key) is not None]


def _changed_fields(conn: Connection, row, changes: dict) -> list[dict]:
    _check_links(conn, changes)
    return [
        _field(conn, key, getattr(row, key), new) for key, new in changes.items() if _differs(getattr(row, key), new)
    ]


def _differs(old: Any, new: Any) -> bool:
    new = new.isoformat() if isinstance(new, date) else new
    return (old if old != "" else None) != (new if new != "" else None)


def _card(title: str, fields: list[dict], effects: list[str] | None = None) -> dict:
    return {"title": title, "fields": fields, "effects": effects or []}


# ---------- Cards ----------


def _new_organization(conn: Connection, _ctx: Context, args: NewOrganization) -> dict:
    body = _body(args, OrganizationIn)
    return _card(f"Add organization {body.name}?", _new_fields(conn, body.model_dump()))


def _edit_organization(conn: Connection, _ctx: Context, args: OrganizationEdit) -> dict | None:
    row = queries.get_row(conn, o, args.organization_id, "Organization")
    fields = _changed_fields(
        conn, row, _body(args, OrganizationPatch, drop="organization_id").model_dump(exclude_unset=True)
    )
    return _card(f"Edit organization {row.name}?", fields) if fields else None


def _new_contact(conn: Connection, _ctx: Context, args: NewContact) -> dict:
    body = _body(args, ContactIn)
    return _card(f"Add contact {body.name}?", _new_fields(conn, body.model_dump()))


def _edit_contact(conn: Connection, _ctx: Context, args: ContactEdit) -> dict | None:
    row = queries.get_row(conn, c, args.contact_id, "Contact")
    fields = _changed_fields(conn, row, _body(args, ContactPatch, drop="contact_id").model_dump(exclude_unset=True))
    return _card(f"Edit contact {row.name}?", fields) if fields else None


def _new_deal(conn: Connection, ctx: Context, args: NewDeal) -> dict:
    values = _body(args, DealIn).model_dump()
    # R-REC-2, as create_deal applies it: the stage's probability, and a Won deal closes today at the latest.
    if values["probability"] is None:
        values["probability"] = rules.default_probability(values["stage"])
    close = values["close_date"].isoformat() if values["close_date"] else None
    values["close_date"] = rules.close_date_for_stage(values["stage"], close, ctx.today)
    return _card(f"Add deal {values['name']}?", _new_fields(conn, values))


def _edit_deal(conn: Connection, ctx: Context, args: DealEdit | DealMove) -> dict | None:
    row = queries.get_row(conn, d, args.deal_id, "Deal")
    changes = _body(args, DealPatch, drop="deal_id").model_dump(exclude_unset=True)
    new_stage = changes.get("stage") or row.stage
    stage_changed = new_stage != row.stage
    if stage_changed:
        changes.pop("probability", None)  # the new stage's probability wins, as in update_deal
    fields = _changed_fields(conn, row, changes)
    if not fields:
        return None
    effects = _deal_effects(row, changes, new_stage, ctx.today) if stage_changed or "close_date" in changes else []
    only_stage = stage_changed and len(fields) == 1
    title = f"Move {row.name} to {new_stage}?" if only_stage else f"Edit deal {row.name}?"
    return _card(title, fields, effects)


def _deal_effects(row, changes: dict, new_stage: str, today: date) -> list[str]:
    """R-COP-25: what the app's rules will also do (R-REC-2 and the stage-change entry)."""
    effects = []
    if new_stage != row.stage:
        probability = rules.default_probability(new_stage)
        if probability != row.probability:
            effects.append(f"Probability: from {row.probability}% to {probability}%")
    asked = (
        changes["close_date"].isoformat() if changes.get("close_date") else changes.get("close_date", row.close_date)
    )
    close = rules.close_date_for_stage(new_stage, asked, today)
    if close != asked:
        effects.append("The close date becomes today")
    if new_stage != row.stage:
        effects.append(f"The deal's timeline records the move from {row.stage} to {new_stage}")
    return effects


def _new_activity(conn: Connection, _ctx: Context, args: NewActivity) -> dict:
    body = _body(args, ActivityIn)
    if body.contact_id is None and body.deal_id is None:
        raise ApiError(422, activities.NEEDS_PARENT, {"contact_id": activities.NEEDS_PARENT})
    fields = _new_fields(conn, body.model_dump())
    on = (
        queries.get_row(conn, d, body.deal_id, "Deal")
        if body.deal_id
        else queries.get_row(conn, c, body.contact_id, "Contact")
    )
    return _card(f"Log {'an' if body.type == 'email' else 'a'} {body.type} on {on.name}?", fields)


def _follow_up(done: bool) -> Callable[[Connection, Context, FollowUp], dict | None]:
    def card(conn: Connection, _ctx: Context, args: FollowUp) -> dict | None:
        row = activities._manual(conn, args.activity_id)
        if row.follow_up_date is None:
            raise ApiError(409, "This activity has no follow-up")
        if bool(row.done) == done:
            return None
        what = f"“{_short(row.description)}”" if row.description else f"due {day(row.follow_up_date)}"
        words = ("Not done", "Done") if done else ("Done", "Not done")
        field = {"label": "Follow-up", "from": words[0], "to": words[1], "mono": False}
        return _card(f"Mark the follow-up {what} {'done' if done else 'not done'}?", [field])

    return card


def _short(text: str, limit: int = 60) -> str:
    return text if len(text) <= limit else text[:limit].rstrip() + "…"


# ---------- Running a confirmed change, as the signed-in person ----------


def _run_edit_deal(conn: Connection, ctx: Context, args: DealEdit | DealMove) -> dict:
    return deals.update_deal(args.deal_id, _body(args, DealPatch, drop="deal_id"), conn, ctx.now, ctx.user)


def _run_follow_up(done: bool) -> Callable[[Connection, Context, FollowUp], dict]:
    run = activities.mark_done if done else activities.undo_done
    return lambda conn, ctx, args: run(args.activity_id, conn, ctx.now, ctx.user)


@dataclass(frozen=True)
class Change:
    name: str
    description: str
    args: type[Args]
    card: Callable[[Connection, Context, Any], dict | None]  # None: the change would change nothing
    run: Callable[[Connection, Context, Any], dict]


CHANGES = [
    Change(
        "create_organization",
        "Add an organization.",
        NewOrganization,
        _new_organization,
        lambda conn, ctx, args: organizations.create_organization(_body(args, OrganizationIn), conn, ctx.now, ctx.user),
    ),
    Change(
        "update_organization",
        f"Edit an organization. {CLEAR}",
        OrganizationEdit,
        _edit_organization,
        lambda conn, ctx, args: organizations.update_organization(
            args.organization_id, _body(args, OrganizationPatch, drop="organization_id"), conn, ctx.now, ctx.user
        ),
    ),
    Change(
        "create_contact",
        "Add a contact.",
        NewContact,
        _new_contact,
        lambda conn, ctx, args: contacts.create_contact(_body(args, ContactIn), conn, ctx.now, ctx.user),
    ),
    Change(
        "update_contact",
        f"Edit a contact, including their status. {CLEAR}",
        ContactEdit,
        _edit_contact,
        lambda conn, ctx, args: contacts.update_contact(
            args.contact_id, _body(args, ContactPatch, drop="contact_id"), conn, ctx.now, ctx.user
        ),
    ),
    Change(
        "create_deal",
        "Add a deal.",
        NewDeal,
        _new_deal,
        lambda conn, ctx, args: deals.create_deal(_body(args, DealIn), conn, ctx.now, ctx.user),
    ),
    Change("update_deal", f"Edit a deal. {CLEAR}", DealEdit, _edit_deal, _run_edit_deal),
    Change("move_deal", "Move a deal to another stage.", DealMove, _edit_deal, _run_edit_deal),
    Change(
        "log_activity",
        "Log a note, call or email on a contact or a deal, with an optional follow-up date.",
        NewActivity,
        _new_activity,
        lambda conn, ctx, args: activities.create_activity(_body(args, ActivityIn), conn, ctx.now, ctx.user),
    ),
    Change(
        "mark_follow_up_done", "Mark an activity's follow-up done.", FollowUp, _follow_up(True), _run_follow_up(True)
    ),
    Change(
        "undo_follow_up_done",
        "Mark an activity's follow-up not done.",
        FollowUp,
        _follow_up(False),
        _run_follow_up(False),
    ),
]
CHANGES_BY_NAME = {change.name: change for change in CHANGES}


def write_card(ctx: Context, change: Change, args: Args) -> dict | None:
    """The card for this change, from the records as they are now. None when it would change nothing."""
    with ctx.engine.begin() as conn:
        card = change.card(conn, ctx, args)
    if card is None:
        return None
    return {"tool": change.name, "arguments": args.model_dump(mode="json", exclude_unset=True), **card}


def run_change(ctx: Context, change: Change, args: Args) -> dict:
    """One transaction of its own, committed before the conversation goes on."""
    with ctx.engine.begin() as conn:
        return change.run(conn, ctx, args)
