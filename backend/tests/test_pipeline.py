"""Pipeline: card order after drops, moves, timeline entries and totals."""

from backend.app import rules


def ids(board, stage):
    column = next(s for s in board["stages"] if s["stage"] == stage)
    return [d["id"] for d in column["deals"]]


def column_of(api, names, stage="Qualified"):
    """Create deals in one column, in order, and return their ids."""
    return [api.deal(n, stage=stage)["id"] for n in names]


def test_R_PIPE_1_board_has_one_column_per_stage_in_order(api):
    board = api.get("/pipeline")
    assert [s["stage"] for s in board["stages"]] == ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]


def test_R_PIPE_2_new_deals_are_added_at_the_bottom_of_their_column(api):
    a, b, c = column_of(api, "abc")
    assert ids(api.get("/pipeline"), "Qualified") == [a, b, c]


def test_R_PIPE_2_drop_at_the_top(api):
    a, b, c = column_of(api, "abc")
    board = api.post(f"/deals/{c}/move", {"stage": "Qualified", "before_id": a}, expect=200)
    assert ids(board, "Qualified") == [c, a, b]


def test_R_PIPE_2_drop_in_the_middle(api):
    a, b, c = column_of(api, "abc")
    board = api.post(f"/deals/{c}/move", {"stage": "Qualified", "before_id": b}, expect=200)
    assert ids(board, "Qualified") == [a, c, b]


def test_R_PIPE_2_drop_at_the_bottom(api):
    a, b, c = column_of(api, "abc")
    board = api.post(f"/deals/{a}/move", {"stage": "Qualified", "before_id": None}, expect=200)
    assert ids(board, "Qualified") == [b, c, a]


def test_R_PIPE_2_drop_into_another_column_in_the_middle(api):
    a, b, c = column_of(api, "abc", "Proposal")
    mover = api.deal("mover", stage="New")["id"]
    board = api.post(f"/deals/{mover}/move", {"stage": "Proposal", "before_id": b}, expect=200)
    assert ids(board, "Proposal") == [a, mover, b, c]
    assert ids(board, "New") == []


def test_R_PIPE_2_drop_into_an_empty_column(api):
    mover = api.deal("mover", stage="New")["id"]
    board = api.post(f"/deals/{mover}/move", {"stage": "Negotiation", "before_id": None}, expect=200)
    assert ids(board, "Negotiation") == [mover]


def test_R_PIPE_2_order_survives_a_reload(api, make_api):
    a, b, c = column_of(api, "abc")
    api.post(f"/deals/{c}/move", {"stage": "Qualified", "before_id": b}, expect=200)
    # a fresh app on the same file, as after a restart
    from backend.app.main import create_app
    from backend.tests.conftest import NOW, Api, verifier

    path = api.app.state.database.database
    again = Api(create_app(path, now=lambda: NOW, verifier=verifier()))
    assert ids(again.get("/pipeline"), "Qualified") == [a, c, b]


# Enough halvings of one gap to run out of room, while staying quick.
MANY = 25


def test_R_PIPE_2_many_moves_in_the_same_gap_keep_the_order(api):
    """Halving the same gap runs out of room. The column is renumbered and the order stays right."""
    a, b = column_of(api, "ab")
    movers = column_of(api, [f"m{i}" for i in range(MANY)], "New")
    expected_between = []
    for mover in movers:
        # Always drop just above b, so every card squeezes into the gap between a and b.
        api.post(f"/deals/{mover}/move", {"stage": "Qualified", "before_id": b}, expect=200)
        expected_between.append(mover)
    board = api.get("/pipeline")
    assert ids(board, "Qualified") == [a, *expected_between, b]
    positions = [d["position"] for d in next(s for s in board["stages"] if s["stage"] == "Qualified")["deals"]]
    assert positions == sorted(positions) and len(set(positions)) == len(positions)


def test_R_PIPE_2_many_moves_at_the_top_of_a_column(api):
    first = column_of(api, "a")[0]
    movers = column_of(api, [f"m{i}" for i in range(MANY)], "New")
    order = [first]
    for mover in movers:
        api.post(f"/deals/{mover}/move", {"stage": "Qualified", "before_id": order[0]}, expect=200)
        order.insert(0, mover)
    assert ids(api.get("/pipeline"), "Qualified") == order


def test_R_PIPE_2_move_within_a_column_changes_only_the_place(api):
    a, *_ = column_of(api, "abc", "Proposal")
    deal_before = api.get(f"/deals/{a}")
    api.post(f"/deals/{a}/move", {"stage": "Proposal", "before_id": None}, expect=200)
    deal_after = api.get(f"/deals/{a}")
    assert deal_after["stage"] == "Proposal" and deal_after["probability"] == deal_before["probability"]
    assert deal_after["timeline"] == []


def test_R_PIPE_2_a_before_id_from_another_column_is_rejected(api):
    a = api.deal("a", stage="New")["id"]
    other = api.deal("other", stage="Won")["id"]
    api.request("POST", f"/deals/{a}/move", 422, json={"stage": "New", "before_id": other})
    api.request("POST", f"/deals/{a}/move", 422, json={"stage": "New", "before_id": a})
    api.request("POST", "/deals/999/move", 404, json={"stage": "New"})
    api.request("POST", f"/deals/{a}/move", 422, json={"stage": "Nowhere"})


def test_R_REC_2_move_to_another_column_sets_that_stages_probability(api):
    deal = api.deal("D", stage="New", probability=9)
    api.post(f"/deals/{deal['id']}/move", {"stage": "Negotiation"}, expect=200)
    assert api.get(f"/deals/{deal['id']}")["probability"] == 70


def test_R_REC_2_a_hand_set_probability_is_kept_when_moved_within_its_column(api):
    a, _ = column_of(api, "ab", "Proposal")
    api.patch(f"/deals/{a}", {"probability": 55})
    api.post(f"/deals/{a}/move", {"stage": "Proposal", "before_id": None}, expect=200)
    assert api.get(f"/deals/{a}")["probability"] == 55


def test_R_PIPE_3_move_adds_a_timeline_entry_to_the_deal_and_to_recent_activity(api):
    contact = api.contact("A")
    deal = api.deal("D", stage="Proposal", contact_id=contact["id"])
    api.post(f"/deals/{deal['id']}/move", {"stage": "Negotiation"}, expect=200)
    [entry] = api.get(f"/deals/{deal['id']}")["timeline"]
    assert entry["description"] == "Moved from Proposal to Negotiation"
    assert api.get("/dashboard")["recent_activity"][0]["description"] == "Moved from Proposal to Negotiation"


def test_R_PIPE_3_moving_to_won_and_lost_adds_entries(api):
    won = api.deal("W", stage="Negotiation")["id"]
    lost = api.deal("L", stage="Negotiation")["id"]
    api.post(f"/deals/{won}/move", {"stage": "Won"}, expect=200)
    api.post(f"/deals/{lost}/move", {"stage": "Lost"}, expect=200)
    assert api.get(f"/deals/{won}")["timeline"][0]["description"] == "Moved from Negotiation to Won"
    assert api.get(f"/deals/{lost}")["timeline"][0]["description"] == "Moved from Negotiation to Lost"


def test_R_PIPE_3_a_failed_move_leaves_no_entry_behind(api):
    deal = api.deal("D", stage="New")
    api.request("POST", f"/deals/{deal['id']}/move", 422, json={"stage": "Qualified", "before_id": 999})
    detail = api.get(f"/deals/{deal['id']}")
    assert detail["stage"] == "New" and detail["timeline"] == []


def test_R_PIPE_4_totals_count_open_deals_and_exclude_won_and_lost(api):
    api.deal("n", stage="New", value_cents=100_000)  # 5% -> 5,000
    api.deal("p", stage="Proposal", value_cents=200_000)  # 40% -> 80,000
    api.deal("w", stage="Won", value_cents=900_000)
    api.deal("l", stage="Lost", value_cents=700_000)
    board = api.get("/pipeline")
    assert board["totals"] == {"count": 2, "value_cents": 300_000, "expected_revenue_cents": 85_000}


def test_R_PIPE_4_column_totals_are_per_column(api):
    api.deal("p1", stage="Proposal", value_cents=200_000)
    api.deal("p2", stage="Proposal", value_cents=300_000, probability=50)
    api.deal("w", stage="Won", value_cents=900_000)
    columns = {s["stage"]: s for s in api.get("/pipeline")["stages"]}
    assert (columns["Proposal"]["count"], columns["Proposal"]["value_cents"]) == (2, 500_000)
    assert columns["Proposal"]["expected_revenue_cents"] == 80_000 + 150_000
    assert columns["Won"]["value_cents"] == 900_000 and columns["Won"]["expected_revenue_cents"] == 900_000
    assert columns["New"] == {"stage": "New", "count": 0, "value_cents": 0, "expected_revenue_cents": 0, "deals": []}


def test_R_PIPE_4_totals_change_after_a_move(api):
    deal = api.deal("p", stage="Proposal", value_cents=200_000)
    board = api.post(f"/deals/{deal['id']}/move", {"stage": "Won"}, expect=200)
    assert board["totals"] == {"count": 0, "value_cents": 0, "expected_revenue_cents": 0}


def test_R_PIPE_5_a_deal_created_in_a_column_starts_at_that_stage(api):
    deal = api.deal("D", stage="Negotiation")
    assert deal["stage"] == "Negotiation" and deal["probability"] == rules.STAGE_PROBABILITY["Negotiation"]
    assert ids(api.get("/pipeline"), "Negotiation") == [deal["id"]]


def test_R_PIPE_1_cards_carry_what_the_card_shows(api):
    org = api.org("Acme")
    api.deal("D", stage="Proposal", organization_id=org["id"], value_cents=500_000, close_date="2026-03-01")
    [card] = next(s for s in api.get("/pipeline")["stages"] if s["stage"] == "Proposal")["deals"]
    assert card["name"] == "D" and card["organization_name"] == "Acme"
    assert card["value_cents"] == 500_000 and card["close_date"] == "2026-03-01" and card["late"] is True
