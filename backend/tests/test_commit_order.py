"""A change is saved before the server answers, so the page's next read cannot get the old data."""

from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app import db
from backend.tests.conftest import auth_header


def test_a_change_is_committed_before_the_response_is_sent(api):
    deal = api.deal(value_cents=100_000)
    seen = []

    async def spy(scope, receive, send):
        async def checking_send(message):
            if message["type"] == "http.response.start":
                # A separate connection sees only what has been committed.
                with api.app.state.engine.connect() as conn:
                    query = select(db.deals.c.value_cents).where(db.deals.c.id == deal["id"])
                    seen.append(conn.execute(query).scalar_one())
            await send(message)

        await api.app(scope, receive, checking_send)

    client = TestClient(spy, headers=auth_header())
    response = client.patch(f"/api/deals/{deal['id']}", json={"value_cents": 50_000})

    assert response.status_code == 200
    assert seen == [50_000]
