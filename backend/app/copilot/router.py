"""The Copilot's routes. Replies stream as newline-delimited JSON, one event per line."""

import json
from collections.abc import Iterator
from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..auth import CurrentUser, User
from ..schemas import ApiError
from . import conversation
from .model import PROBLEM_WORDS, ModelClient
from .tools import Context

router = APIRouter(prefix="/copilot", tags=["copilot"])

MAX_MESSAGE = 2000  # R-COP-2
MAX_HISTORY = 400


class HistoryMessage(BaseModel):
    role: Literal["user", "assistant", "tool"]
    content: str | None = None
    tool_calls: list[dict] | None = None
    tool_call_id: str | None = None


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE)
    history: list[HistoryMessage] = Field(default_factory=list, max_length=MAX_HISTORY)


class ConfirmIn(BaseModel):
    card: dict
    history: list[HistoryMessage] = Field(min_length=1, max_length=MAX_HISTORY)


def _model(request: Request) -> ModelClient:
    return request.app.state.model


def _context(request: Request, user: User) -> Context:
    return Context(engine=request.app.state.engine, now=request.app.state.now(), user=user)


def _history(messages: list[HistoryMessage]) -> list[dict]:
    return [m.model_dump(exclude_none=True) for m in messages]


def _stream(events: Iterator[dict]) -> StreamingResponse:
    lines = (json.dumps(event, ensure_ascii=False) + "\n" for event in events)
    return StreamingResponse(lines, media_type="application/x-ndjson", headers={"Cache-Control": "no-store"})


def _no_key() -> Iterator[dict]:
    yield {"type": "problem", "kind": "no_key", "message": PROBLEM_WORDS["no_key"]}


@router.get("")
def status(request: Request):
    """R-COP-19, R-COP-21: whether a key is set, and the model's name for the privacy note."""
    model = _model(request)
    return {"ready": model.ready, "model": model.name}


@router.post("")
def send(body: MessageIn, request: Request, user: CurrentUser):
    model = _model(request)
    if not model.ready:
        return _stream(_no_key())
    message = body.message.strip()
    if not message:
        raise ApiError(422, "Type a message first.", {"message": "Required"})
    return _stream(conversation.start(_context(request, user), model, _history(body.history), message))


@router.post("/confirm")
def confirm(body: ConfirmIn, request: Request, user: CurrentUser):
    """R-COP-12: the card is checked again against the records before anything runs."""
    history = _history(body.history)
    conversation.parse_card(body.card)
    waiting = history[-1].get("tool_calls") or []
    if not any(call.get("id") == body.card.get("call_id") for call in waiting):
        raise ApiError(409, "Nothing is waiting for confirmation.")
    return _stream(conversation.confirm(_context(request, user), _model(request), history, body.card))
