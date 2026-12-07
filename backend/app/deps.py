"""Request-scoped helpers: a transaction per request, and the clock."""

from datetime import date, datetime

from fastapi import Request


def get_conn(request: Request):
    """One transaction per request: committed on success, rolled back on any error."""
    with request.app.state.engine.begin() as conn:
        yield conn


def get_now(request: Request) -> datetime:
    return request.app.state.now()


def get_today(request: Request) -> date:
    return request.app.state.now().date()
