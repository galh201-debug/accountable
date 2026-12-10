"""The people who have signed in: their email and full name, kept up to date from their token."""

from sqlalchemy import select
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.engine import Engine

from . import db

p = db.people
INSERTS = {"postgresql": postgresql.insert, "sqlite": sqlite.insert}


def remember(engine: Engine, user_id: str, email: str, full_name: str | None) -> None:
    """Write only when something is new, so most requests just read."""
    with engine.connect() as conn:
        saved = conn.execute(select(p.c.email, p.c.full_name).where(p.c.id == user_id)).first()
    if saved is not None and tuple(saved) == (email, full_name):
        return
    details = {"email": email, "full_name": full_name}
    # One step, so two requests arriving together can't both try to add the same person.
    statement = INSERTS[engine.dialect.name](p).values(id=user_id, **details)
    with engine.begin() as conn:
        conn.execute(statement.on_conflict_do_update(index_elements=[p.c.id], set_=details))
