"""Request-scoped helpers: a transaction per request, and the clock."""

from collections.abc import Iterator
from datetime import date, datetime
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.engine import Connection


def get_conn(request: Request) -> Iterator[Connection]:
    """One transaction per request: committed on success, rolled back on any error."""
    with request.app.state.engine.begin() as conn:
        yield conn


def get_now(request: Request) -> datetime:
    return request.app.state.now()


def get_today(request: Request) -> date:
    return request.app.state.now().date()


# scope="function" ends the transaction, and so commits it, before the response is sent.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
Now = Annotated[datetime, Depends(get_now)]
Today = Annotated[date, Depends(get_today)]
