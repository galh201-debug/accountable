"""Sample data: sizes, spread, dates and repeatability (R-SEED-*, R-RUN-3, R-RUN-5)."""

from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app import db, seed
from backend.app.main import create_app
from backend.tests.conftest import NOW, TODAY, Api


def test_R_SEED_1_sizes(seeded):
    orgs, contacts, deals = seeded.get("/organizations"), seeded.get("/contacts"), seeded.get("/deals")
    assert 11 <= len(orgs) <= 13
    assert len({o["industry"] for o in orgs}) >= 6
    assert 30 <= len(contacts) <= 40
    assert {c["status"] for c in contacts} == {"lead", "qualified", "customer"}
    assert 25 <= len(deals) <= 35
    assert {d["stage"] for d in deals} == {"New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"}
    with seeded.app.state.engine.connect() as conn:
        activity_count = len(conn.execute(select(db.activities)).all())
    assert 40 <= activity_count <= 60


def test_R_SEED_1_every_organization_has_contacts_and_a_contact_has_no_organization(seeded):
    assert all(o["contact_count"] > 0 for o in seeded.get("/organizations"))
    assert any(c["organization_id"] is None for c in seeded.get("/contacts"))
    assert any(d["organization_id"] is None for d in seeded.get("/deals"))


def test_R_SEED_2_won_and_lost_are_spread_over_the_past_12_months(seeded):
    months = seeded.get("/dashboard")["won_by_month"]
    assert sum(1 for m in months if m["deals_won"] > 0) >= 9
    assert months[-1]["deals_won"] >= 1  # something won this month, so the tile is not empty
    lost = [d for d in seeded.get("/deals") if d["stage"] == "Lost"]
    assert len(lost) >= 3 and len({d["close_date"][:7] for d in lost}) >= 3
    assert all(date.fromisoformat(d["close_date"]) <= TODAY for d in lost)


def test_R_SEED_2_open_deals_close_over_the_next_3_months(seeded):
    open_deals = [d for d in seeded.get("/deals") if d["stage"] in ("New", "Qualified", "Proposal", "Negotiation")]
    ahead = [date.fromisoformat(d["close_date"]) for d in open_deals if not d["late"]]
    assert len(ahead) >= 8
    assert all(TODAY <= d <= TODAY + timedelta(days=92) for d in ahead)


def test_R_SEED_2_at_least_three_late_deals(seeded):
    late = [d for d in seeded.get("/deals") if d["late"]]
    assert len(late) >= 3
    assert all(d["stage"] not in ("Won", "Lost") for d in late)


def test_R_SEED_3_follow_ups_soon_overdue_and_done(seeded):
    dashboard = seeded.get("/dashboard")["follow_ups"]
    assert len(dashboard["overdue"]) >= 3 and len(dashboard["upcoming"]) >= 3
    soon = [f for f in dashboard["upcoming"] if date.fromisoformat(f["follow_up_date"]) <= TODAY + timedelta(days=7)]
    assert len(soon) >= 3
    with seeded.app.state.engine.connect() as conn:
        done = conn.execute(select(db.activities).where(db.activities.c.done.is_(True))).all()
    assert len(done) >= 3


def test_R_SEED_4_dates_are_relative_to_the_day_of_seeding(make_api):
    later = make_api(now=datetime(2026, 9, 1, 8, 0))
    seed.seed_database(later.app.state.engine, date(2026, 9, 1))
    deals = later.get("/deals")
    assert len([d for d in deals if d["late"]]) >= 3
    assert len(later.get("/dashboard")["follow_ups"]["upcoming"]) >= 3
    assert later.get("/dashboard")["won_by_month"][-1]["month"] == "2026-09"
    assert max(a["occurred_at"] for a in later.get("/dashboard")["recent_activity"]) < "2026-09-02"


def _snapshot(api: Api, today: date) -> dict:
    """The seeded data with every date replaced by its distance in days from `today`."""
    out = {}
    with api.app.state.engine.connect() as conn:
        for table in (db.organizations, db.contacts, db.deals, db.activities):
            rows = []
            for row in conn.execute(select(table).order_by(table.c.id)).mappings():
                clean = {}
                for key, value in row.items():
                    if key in ("created_at", "updated_at"):
                        continue
                    if key in ("close_date", "follow_up_date") and value:
                        value = (date.fromisoformat(value) - today).days
                    elif key == "occurred_at" and value:
                        value = (datetime.fromisoformat(value).date() - today).days
                    clean[key] = value
                rows.append(clean)
            out[table.name] = rows
    return out


def test_R_SEED_5_seeding_twice_gives_the_same_data(make_api):
    api = make_api(seed=True)
    first = _snapshot(api, TODAY)
    seed.seed_database(api.app.state.engine, TODAY)
    assert _snapshot(api, TODAY) == first


def test_R_SEED_5_a_later_seed_differs_only_by_the_shift_in_dates(make_api):
    now_a, now_b = datetime(2026, 3, 15, 10), datetime(2026, 11, 2, 10)
    a, b = make_api(seed=False, now=now_a), make_api(seed=False, now=now_b)
    seed.seed_database(a.app.state.engine, now_a.date())
    seed.seed_database(b.app.state.engine, now_b.date())
    snap_a, snap_b = _snapshot(a, now_a.date()), _snapshot(b, now_b.date())
    # Won and Lost deals are placed in calendar months, so their exact day can differ.
    for snap in (snap_a, snap_b):
        for deal in snap["deals"]:
            if deal["stage"] in ("Won", "Lost"):
                deal.pop("close_date")
        snap["activities"] = [x for x in snap["activities"] if x["kind"] == "manual"]
    assert snap_a == snap_b


def test_R_RUN_3_seed_command_resets_everything_to_the_sample_data(seeded):
    org = seeded.org("Extra")
    for deal in seeded.get("/deals")[:5]:
        seeded.delete(f"/deals/{deal['id']}")
    before = len(seeded.get("/organizations"))
    seed.seed_database(seeded.app.state.engine, TODAY)
    assert len(seeded.get("/organizations")) == before - 1
    assert len(seeded.get("/deals")) >= 25
    seeded.request("GET", f"/organizations/{org['id']}", 404) if org["id"] > 12 else None


def test_R_RUN_5_a_new_database_fills_itself_and_an_existing_one_is_left_alone(tmp_path):
    path = tmp_path / "fresh.db"
    first = Api(TestClient(create_app(path, now=lambda: NOW)), None)
    assert len(first.get("/deals")) >= 25
    first.org("Mine")
    count = len(first.get("/organizations"))
    again = Api(TestClient(create_app(path, now=lambda: NOW)), None)  # a restart: file exists, no re-seed
    assert len(again.get("/organizations")) == count


def test_R_RUN_5_the_seed_cli_resets_the_configured_database(tmp_path, monkeypatch):
    path = tmp_path / "cli.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    from backend.app import cli_seed

    cli_seed.main()
    engine = db.make_engine(path)
    with engine.connect() as conn:
        assert len(conn.execute(select(db.deals)).all()) >= 25
