from datetime import date

from backend.app import rules

TODAY = date(2026, 3, 15)


def test_R_REC_1_stage_probabilities():
    assert rules.STAGE_PROBABILITY == {
        "New": 5,
        "Qualified": 20,
        "Proposal": 40,
        "Negotiation": 70,
        "Won": 100,
        "Lost": 0,
    }


def test_R_REC_3_expected_revenue_is_value_times_probability():
    assert rules.expected_revenue_cents(1_000_000, 40) == 400_000
    assert rules.expected_revenue_cents(12_345, 5) == 617  # rounded to whole cents
    assert rules.expected_revenue_cents(0, 70) == 0


def test_R_REC_4_open_and_past_close_date_is_late():
    assert rules.is_late("Proposal", "2026-03-14", TODAY)
    assert rules.is_late("New", "2020-01-01", TODAY)


def test_R_REC_4_due_today_or_later_is_not_late():
    assert not rules.is_late("Proposal", "2026-03-15", TODAY)
    assert not rules.is_late("Proposal", "2026-03-16", TODAY)
    assert not rules.is_late("Proposal", None, TODAY)


def test_R_REC_4_won_and_lost_are_never_late():
    assert not rules.is_late("Won", "2020-01-01", TODAY)
    assert not rules.is_late("Lost", "2020-01-01", TODAY)


def test_R_REC_3_open_stages_exclude_won_and_lost():
    assert rules.OPEN_STAGES == ["New", "Qualified", "Proposal", "Negotiation"]
    assert not rules.is_open("Won") and not rules.is_open("Lost")


def test_R_PIPE_2_position_between_neighbours():
    assert rules.place_between(None, None) == 1000
    assert rules.place_between(None, 1000) < 1000
    assert rules.place_between(2000, None) > 2000
    assert rules.place_between(1000, 2000) == 1500


def test_R_PIPE_3_stage_change_text():
    assert rules.stage_change_text("Proposal", "Negotiation") == "Moved from Proposal to Negotiation"
