"""Dashboard figures, checked against a small dataset worked out by hand.

The clock is fixed at 15 March 2026. Dataset (values in dollars):

    Won   10,000 closed 2 Mar 2026     Won    5,000 closed 10 Mar 2026
    Won   20,000 closed 20 Jan 2026    Lost   7,000
    New    1,000 (5%)                  Qualified 2,000 (20%)
    Proposal 4,000 (40%)               Negotiation 10,000 (70%) and 3,000 (70%)
"""

import pytest

DOLLAR = 100


@pytest.fixture
def known(api):
    api.deal("A", stage="Won", value_cents=10_000 * DOLLAR, close_date="2026-03-02")
    api.deal("B", stage="Won", value_cents=5_000 * DOLLAR, close_date="2026-03-10")
    api.deal("C", stage="Won", value_cents=20_000 * DOLLAR, close_date="2026-01-20")
    api.deal("D", stage="Lost", value_cents=7_000 * DOLLAR)
    api.deal("E", stage="New", value_cents=1_000 * DOLLAR)
    api.deal("F", stage="Qualified", value_cents=2_000 * DOLLAR)
    api.deal("G", stage="Proposal", value_cents=4_000 * DOLLAR)
    api.deal("H", stage="Negotiation", value_cents=10_000 * DOLLAR)
    api.deal("I", stage="Negotiation", value_cents=3_000 * DOLLAR)
    return api


def test_R_DASH_1_won_by_month_covers_the_last_12_months_oldest_first(known):
    months = known.get("/dashboard")["won_by_month"]
    assert months[0]["month"] == "2025-04"
    assert months[-1]["month"] == "2026-03"
    assert len(months) == 12


def test_R_DASH_1_deals_won_and_revenue_won_per_month(known):
    by_month = {m["month"]: m for m in known.get("/dashboard")["won_by_month"]}
    assert by_month["2026-03"] == {"month": "2026-03", "deals_won": 2, "revenue_cents": 15_000 * DOLLAR}
    assert by_month["2026-01"] == {"month": "2026-01", "deals_won": 1, "revenue_cents": 20_000 * DOLLAR}
    assert by_month["2026-02"]["deals_won"] == 0 and by_month["2026-02"]["revenue_cents"] == 0
    assert sum(m["deals_won"] for m in by_month.values()) == 3


def test_R_DASH_1_deals_won_over_a_year_ago_are_left_out(api):
    api.deal("Old", stage="Won", close_date="2025-03-20")
    assert sum(m["deals_won"] for m in api.get("/dashboard")["won_by_month"]) == 0


def test_R_DASH_2_tiles(known):
    assert known.get("/dashboard")["tiles"] == {
        "revenue_won_month_cents": 15_000 * DOLLAR,
        "deals_won_month": 2,
        "open_pipeline_cents": 20_000 * DOLLAR,
        # 1000x5% + 2000x20% + 4000x40% + 13000x70% = 50 + 400 + 1600 + 9100
        "expected_revenue_cents": 11_150 * DOLLAR,
        "open_deal_count": 5,
    }


def test_R_DASH_2_pipeline_by_stage_has_open_stages_only(known):
    pipeline = known.get("/dashboard")["pipeline"]
    assert [p["stage"] for p in pipeline] == ["New", "Qualified", "Proposal", "Negotiation"]
    assert pipeline[3] == {
        "stage": "Negotiation",
        "count": 2,
        "value_cents": 13_000 * DOLLAR,
        "expected_revenue_cents": 9_100 * DOLLAR,
    }
    assert pipeline[0]["value_cents"] == 1_000 * DOLLAR and pipeline[0]["expected_revenue_cents"] == 50 * DOLLAR


def test_R_DASH_3_funnel_counts_later_stages_toward_earlier_ones(known):
    funnel = {f["stage"]: f for f in known.get("/dashboard")["funnel"]}
    # New: everything except Lost = 1+2+4+10+3 open, + 10+5+20 won
    assert funnel["New"]["value_cents"] == 55_000 * DOLLAR
    assert funnel["Qualified"]["value_cents"] == 54_000 * DOLLAR  # all but the New deal
    assert funnel["Proposal"]["value_cents"] == 52_000 * DOLLAR  # all but New and Qualified
    assert funnel["Negotiation"]["value_cents"] == 48_000 * DOLLAR  # 13 open + 35 won
    assert funnel["Won"]["value_cents"] == 35_000 * DOLLAR
    assert [f["count"] for f in known.get("/dashboard")["funnel"]] == [8, 7, 6, 5, 3]


def test_R_DASH_3_funnel_never_grows_from_stage_to_stage(known):
    values = [f["value_cents"] for f in known.get("/dashboard")["funnel"]]
    assert values == sorted(values, reverse=True)


def test_R_DASH_4_recent_activity_is_newest_first_and_includes_stage_changes(api):
    contact = api.contact("A")
    deal = api.deal("D", stage="New", contact_id=contact["id"])
    api.activity(contact_id=contact["id"], description="oldest", occurred_at="2026-03-01T09:00:00")
    api.activity(contact_id=contact["id"], description="middle", occurred_at="2026-03-05T09:00:00")
    api.patch(f"/deals/{deal['id']}", {"stage": "Qualified"})
    recent = api.get("/dashboard")["recent_activity"]
    assert [r["description"] for r in recent] == ["Moved from New to Qualified", "middle", "oldest"]
    assert recent[0]["deal_id"] == deal["id"] and recent[0]["deal_name"] == "D"  # links to its record
    assert recent[1]["contact_name"] == "A"


def test_R_DASH_4_recent_activity_is_limited_to_ten(api):
    contact = api.contact("A")
    for i in range(15):
        api.activity(contact_id=contact["id"], description=f"n{i}", occurred_at=f"2026-03-{i + 1:02d}T09:00:00")
    recent = api.get("/dashboard")["recent_activity"]
    assert len(recent) == 10 and recent[0]["description"] == "n14"


def test_R_DASH_5_follow_ups_split_into_overdue_and_upcoming(api):
    contact = api.contact("A")
    for text, due in [
        ("late2", "2026-03-10"),
        ("late1", "2026-03-14"),
        ("today", "2026-03-15"),
        ("soon", "2026-03-18"),
    ]:
        api.activity(contact_id=contact["id"], description=text, follow_up_date=due)
    api.activity(contact_id=contact["id"], description="no follow-up")
    follow_ups = api.get("/dashboard")["follow_ups"]
    assert [f["description"] for f in follow_ups["overdue"]] == ["late2", "late1"]
    assert [f["description"] for f in follow_ups["upcoming"]] == ["today", "soon"]


def test_R_DASH_5_done_follow_ups_leave_the_list_and_come_back_on_undo(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"], follow_up_date="2026-03-20")
    api.post(f"/activities/{logged['id']}/done", expect=200)
    assert api.get("/dashboard")["follow_ups"] == {"overdue": [], "upcoming": []}
    api.delete(f"/activities/{logged['id']}/done", expect=200)
    assert len(api.get("/dashboard")["follow_ups"]["upcoming"]) == 1


def test_R_DASH_6_winning_a_deal_changes_the_figures(known):
    before = known.get("/dashboard")
    h = next(d for d in known.get("/deals") if d["name"] == "H")
    known.post(f"/deals/{h['id']}/move", {"stage": "Won"}, expect=200)
    after = known.get("/dashboard")
    assert after["tiles"]["deals_won_month"] == before["tiles"]["deals_won_month"] + 1
    assert after["tiles"]["revenue_won_month_cents"] == before["tiles"]["revenue_won_month_cents"] + 10_000 * DOLLAR
    assert after["tiles"]["open_pipeline_cents"] == before["tiles"]["open_pipeline_cents"] - 10_000 * DOLLAR
    # 10,000 at 70% leaves the open expected revenue
    assert after["tiles"]["expected_revenue_cents"] == 4_150 * DOLLAR
    assert after["funnel"][4]["value_cents"] == 45_000 * DOLLAR
    assert after["won_by_month"][-1]["deals_won"] == 3


def test_R_DASH_6_a_new_follow_up_shows_up(api):
    contact = api.contact("A")
    assert api.get("/dashboard")["follow_ups"]["upcoming"] == []
    api.activity(contact_id=contact["id"], follow_up_date="2026-03-16")
    assert len(api.get("/dashboard")["follow_ups"]["upcoming"]) == 1


def test_R_DASH_6_empty_database_gives_zeroes_not_errors(api):
    dashboard = api.get("/dashboard")
    assert dashboard["tiles"] == {
        "revenue_won_month_cents": 0,
        "deals_won_month": 0,
        "open_pipeline_cents": 0,
        "expected_revenue_cents": 0,
        "open_deal_count": 0,
    }
    assert all(f["value_cents"] == 0 for f in dashboard["funnel"])
