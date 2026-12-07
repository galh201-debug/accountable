"""Request models and the one error shape: { detail, fields }."""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

Stage = Literal["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email"]


class ApiError(Exception):
    def __init__(self, status: int, detail: str, fields: dict[str, str] | None = None):
        self.status = status
        self.detail = detail
        self.fields = fields or {}


class Body(BaseModel):
    model_config = ConfigDict(extra="ignore")

    @field_validator("*", mode="before")
    @classmethod
    def _blank_is_none(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


def _required(value):
    if value is None:
        raise ValueError("Required")
    return value


def _check_value(v):
    if v is not None and v < 0:
        raise ValueError("Must be 0 or more")
    return v


def _check_probability(v):
    if v is not None and not 0 <= v <= 100:
        raise ValueError("Must be between 0 and 100")
    return v


class OrganizationIn(Body):
    name: str
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    _name = field_validator("name", mode="after")(_required)


class OrganizationPatch(Body):
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class ContactIn(Body):
    name: str
    status: Status
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None


class ContactPatch(Body):
    name: str | None = None
    status: Status | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None


class DealIn(Body):
    name: str
    stage: Stage
    value_cents: int
    organization_id: int | None = None
    contact_id: int | None = None
    probability: int | None = None
    close_date: date | None = None

    _value = field_validator("value_cents", mode="after")(_check_value)
    _probability = field_validator("probability", mode="after")(_check_probability)


class DealPatch(Body):
    name: str | None = None
    stage: Stage | None = None
    value_cents: int | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    probability: int | None = None
    close_date: date | None = None

    _value = field_validator("value_cents", mode="after")(_check_value)
    _probability = field_validator("probability", mode="after")(_check_probability)


class MoveIn(Body):
    stage: Stage
    before_id: int | None = None


class ActivityIn(Body):
    type: ActivityType
    contact_id: int | None = None
    deal_id: int | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None


class ActivityPatch(Body):
    type: ActivityType | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None


def validation_fields(errors: list[dict]) -> dict[str, str]:
    """Turn pydantic errors into { field: message }."""
    fields: dict[str, str] = {}
    for err in errors:
        loc = [part for part in err["loc"] if part not in ("body", "query")]
        name = str(loc[-1]) if loc else "body"
        if err["type"] == "missing":
            message = "Required"
        elif err["type"] == "literal_error":
            options = str(err.get("ctx", {}).get("expected", "")).replace("'", "")
            message = f"Must be one of: {options}"
        elif err["type"] == "string_type" or err["type"] == "none_required":
            message = "Required"
        else:
            message = str(err["msg"]).removeprefix("Value error, ")
        fields.setdefault(name, message)
    return fields
