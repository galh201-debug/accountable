"""Records API: required fields, fixed lists, delete rules, probability, timeline, follow-ups."""

import pytest

# ---------- R-DATA-3: required fields ----------


@pytest.mark.parametrize(
    ("path", "body", "field"),
    [
        ("/organizations", {}, "name"),
        ("/organizations", {"name": "   "}, "name"),
        ("/contacts", {"status": "lead"}, "name"),
        ("/contacts", {"name": "Ada"}, "status"),
        ("/deals", {"stage": "New", "value_cents": 100}, "name"),
        ("/deals", {"name": "D", "value_cents": 100}, "stage"),
        ("/deals", {"name": "D", "stage": "New"}, "value_cents"),
        ("/activities", {"contact_id": 1}, "type"),
    ],
)
def test_R_DATA_3_missing_required_field_is_rejected_with_its_name(api, path, body, field):
    api.contact("Someone")  # so contact_id=1 exists
    response = api.request("POST", path, 422, json=body)
    payload = response.json()
    assert field in payload["fields"]
    assert payload["fields"][field] == "Required"
    assert payload["detail"]


def test_R_DATA_3_activity_needs_a_contact_or_a_deal(api):
    response = api.request("POST", "/activities", 422, json={"type": "note"})
    assert "contact_id" in response.json()["fields"]


def test_R_DATA_3_optional_fields_can_be_left_out(api):
    org = api.org("Bare")
    assert org["website"] is None and org["industry"] is None and org["notes"] is None
    contact = api.contact("Bare Contact")
    assert contact["email"] is None and contact["organization_id"] is None
    deal = api.deal("Bare deal")
    assert deal["organization_id"] is None and deal["close_date"] is None


def test_R_DATA_3_a_required_field_cannot_be_blanked_on_edit(api):
    org = api.org("Acme")
    response = api.request("PATCH", f"/organizations/{org['id']}", 422, json={"name": ""})
    assert response.json()["fields"]["name"] == "Required"


def test_R_DATA_3_error_shape_is_detail_and_fields(api):
    payload = api.request("POST", "/organizations", 422, json={}).json()
    assert set(payload) == {"detail", "fields"}
    not_found = api.request("GET", "/deals/999", 404).json()
    assert set(not_found) == {"detail", "fields"} and not_found["fields"] == {}


def test_R_DATA_3_link_to_a_missing_organization_is_rejected(api):
    response = api.request("POST", "/contacts", 422, json={"name": "A", "status": "lead", "organization_id": 99})
    assert "organization_id" in response.json()["fields"]


# ---------- R-DATA-7: fixed lists ----------


def test_R_DATA_7_invalid_stage_is_rejected(api):
    response = api.request("POST", "/deals", 422, json={"name": "D", "stage": "Dreaming", "value_cents": 1})
    assert "stage" in response.json()["fields"]


def test_R_DATA_7_invalid_status_is_rejected(api):
    response = api.request("POST", "/contacts", 422, json={"name": "A", "status": "prospect"})
    assert "status" in response.json()["fields"]
    assert api.request("GET", "/contacts?status=prospect", 422)


def test_R_DATA_7_invalid_activity_type_is_rejected(api):
    contact = api.contact()
    response = api.request("POST", "/activities", 422, json={"type": "fax", "contact_id": contact["id"]})
    assert "type" in response.json()["fields"]


def test_R_DATA_7_all_valid_values_are_accepted(api):
    for status in ("lead", "qualified", "customer"):
        api.contact(f"C {status}", status)
    for stage in ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"):
        api.deal(f"D {stage}", stage)
    contact = api.contact("X")
    for kind in ("note", "call", "email"):
        api.activity(type=kind, contact_id=contact["id"])


def test_R_DATA_2_value_is_stored_as_whole_cents_and_cannot_be_negative(api):
    deal = api.deal("Money", value_cents=1_240_000)
    assert deal["value_cents"] == 1_240_000
    api.request("POST", "/deals", 422, json={"name": "Neg", "stage": "New", "value_cents": -1})
    api.request("POST", "/deals", 422, json={"name": "Frac", "stage": "New", "value_cents": 10.5})


def test_R_DATA_1_changes_are_saved_straight_away(api):
    org = api.org("Saved")
    api.patch(f"/organizations/{org['id']}", {"industry": "Retail"})
    # A brand new app on the same database file sees the change (what a restart does).
    from fastapi.testclient import TestClient

    from backend.app.main import create_app
    from backend.tests.conftest import NOW, Api

    restarted = Api(TestClient(create_app(api.app.state.db_path, seed_if_new=False, now=lambda: NOW)), None)
    assert restarted.get(f"/organizations/{org['id']}")["industry"] == "Retail"


# ---------- Organizations, contacts: list, detail, edit ----------


def test_organizations_list_has_contact_and_deal_counts(api):
    org = api.org("Acme")
    api.contact("A", organization_id=org["id"])
    api.contact("B", organization_id=org["id"])
    api.deal("D", organization_id=org["id"])
    [row] = api.get("/organizations")
    assert (row["contact_count"], row["deal_count"]) == (2, 1)


def test_R_DET_1_organization_detail_has_its_contacts_and_deals(api):
    org = api.org("Acme")
    contact = api.contact("A", organization_id=org["id"])
    deal = api.deal("D", organization_id=org["id"])
    detail = api.get(f"/organizations/{org['id']}")
    assert [c["id"] for c in detail["contacts"]] == [contact["id"]]
    assert [d["id"] for d in detail["deals"]] == [deal["id"]]


def test_R_DET_2_contact_detail_has_organization_deals_and_timeline(api):
    org = api.org("Acme")
    contact = api.contact("A", organization_id=org["id"])
    deal = api.deal("D", organization_id=org["id"], contact_id=contact["id"])
    api.activity(contact_id=contact["id"], description="hello")
    detail = api.get(f"/contacts/{contact['id']}")
    assert detail["organization_name"] == "Acme"
    assert [d["id"] for d in detail["deals"]] == [deal["id"]]
    assert [t["description"] for t in detail["timeline"]] == ["hello"]


def test_R_DET_3_deal_detail_has_organization_contact_and_timeline(api):
    org, contact = api.org("Acme"), api.contact("A")
    deal = api.deal("D", organization_id=org["id"], contact_id=contact["id"])
    api.activity(deal_id=deal["id"], description="note on deal")
    detail = api.get(f"/deals/{deal['id']}")
    assert detail["organization_name"] == "Acme" and detail["contact_name"] == "A"
    assert [t["description"] for t in detail["timeline"]] == ["note on deal"]


def test_R_TBL_3_contacts_can_be_filtered_by_status(api):
    api.contact("L", "lead")
    api.contact("Q", "qualified")
    api.contact("C", "customer")
    assert [c["name"] for c in api.get("/contacts?status=lead")] == ["L"]
    assert [c["name"] for c in api.get("/contacts?status=customer")] == ["C"]
    assert len(api.get("/contacts")) == 3


def test_edit_changes_only_the_fields_sent(api):
    org = api.org("Acme", industry="Retail")
    updated = api.patch(f"/organizations/{org['id']}", {"name": "Acme Ltd"})
    assert updated["name"] == "Acme Ltd" and updated["industry"] == "Retail"
    contact = api.contact("A", organization_id=org["id"])
    unlinked = api.patch(f"/contacts/{contact['id']}", {"organization_id": None})
    assert unlinked["organization_id"] is None and unlinked["organization_name"] is None


# ---------- R-DATA-4 to 6, R-TBL-5: delete rules ----------


def test_R_DATA_4_deleting_an_organization_keeps_and_unlinks_contacts_and_deals(api):
    org = api.org("Acme")
    contact = api.contact("A", organization_id=org["id"])
    deal = api.deal("D", organization_id=org["id"])
    api.delete(f"/organizations/{org['id']}")
    assert api.get(f"/contacts/{contact['id']}")["organization_id"] is None
    assert api.get(f"/deals/{deal['id']}")["organization_id"] is None
    api.request("GET", f"/organizations/{org['id']}", 404)


def test_R_DATA_4_unlinked_records_can_be_linked_to_another_organization(api):
    first, second = api.org("First"), api.org("Second")
    contact = api.contact("A", organization_id=first["id"])
    api.delete(f"/organizations/{first['id']}")
    relinked = api.patch(f"/contacts/{contact['id']}", {"organization_id": second["id"]})
    assert relinked["organization_name"] == "Second"


def test_R_TBL_5_organization_delete_impact_counts_match_the_result(api):
    org = api.org("Acme")
    for name in ("A", "B", "C"):
        api.contact(name, organization_id=org["id"])
    for name in ("D1", "D2"):
        api.deal(name, organization_id=org["id"])
    assert api.get(f"/organizations/{org['id']}/delete-impact") == {"contacts": 3, "deals": 2}
    api.delete(f"/organizations/{org['id']}")
    assert len(api.get("/contacts")) == 3 and len(api.get("/deals")) == 2


def test_R_DATA_5_deleting_a_contact_deletes_its_activities(api):
    contact, other = api.contact("A"), api.contact("B")
    api.activity(contact_id=contact["id"])
    api.activity(contact_id=contact["id"], type="call")
    keep = api.activity(contact_id=other["id"])
    assert api.get(f"/contacts/{contact['id']}/delete-impact")["activities"] == 2
    api.delete(f"/contacts/{contact['id']}")
    dashboard = api.get("/dashboard")
    assert [a["id"] for a in dashboard["recent_activity"]] == [keep["id"]]


def test_R_DATA_5_deleting_a_deal_deletes_its_activities_including_stage_changes(api):
    deal = api.deal("D", stage="New")
    api.patch(f"/deals/{deal['id']}", {"stage": "Qualified"})
    api.activity(deal_id=deal["id"])
    assert api.get(f"/deals/{deal['id']}/delete-impact") == {"activities": 2}
    api.delete(f"/deals/{deal['id']}")
    assert api.get("/dashboard")["recent_activity"] == []


def test_R_DATA_6_deleting_a_contact_clears_it_from_its_deals_and_keeps_the_deals(api):
    contact = api.contact("A")
    deal = api.deal("D", contact_id=contact["id"])
    assert api.get(f"/contacts/{contact['id']}/delete-impact")["deals_cleared"] == 1
    api.delete(f"/contacts/{contact['id']}")
    kept = api.get(f"/deals/{deal['id']}")
    assert kept["contact_id"] is None and kept["contact_name"] is None


def test_R_DATA_6_deleting_a_contact_keeps_the_stage_history_of_its_deals(api):
    contact = api.contact("A")
    deal = api.deal("D", stage="New", contact_id=contact["id"])
    api.patch(f"/deals/{deal['id']}", {"stage": "Qualified"})
    api.activity(contact_id=contact["id"], deal_id=deal["id"])
    # Only the manual activity counts as deleted; the stage change stays with the deal.
    assert api.get(f"/contacts/{contact['id']}/delete-impact")["activities"] == 1
    api.delete(f"/contacts/{contact['id']}")
    timeline = api.get(f"/deals/{deal['id']}")["timeline"]
    assert [t["description"] for t in timeline] == ["Moved from New to Qualified"]


def test_editing_a_won_deals_close_date_cannot_set_a_future_date(api):
    deal = api.deal("D", stage="Won", close_date="2026-02-01")
    assert api.patch(f"/deals/{deal['id']}", {"close_date": "2026-09-01"})["close_date"] == "2026-03-15"
    assert api.patch(f"/deals/{deal['id']}", {"close_date": "2026-01-10"})["close_date"] == "2026-01-10"
    open_deal = api.deal("O", stage="Proposal")
    assert api.patch(f"/deals/{open_deal['id']}", {"close_date": "2026-09-01"})["close_date"] == "2026-09-01"


def test_delete_of_a_missing_record_is_a_404(api):
    for path in ("/organizations/9", "/contacts/9", "/deals/9", "/activities/9"):
        api.request("DELETE", path, 404)


# ---------- R-REC-1, R-REC-2: probability ----------


@pytest.mark.parametrize(
    ("stage", "expected"),
    [("New", 5), ("Qualified", 20), ("Proposal", 40), ("Negotiation", 70), ("Won", 100), ("Lost", 0)],
)
def test_R_REC_2_new_deal_gets_its_stages_probability(api, stage, expected):
    assert api.deal("D", stage=stage)["probability"] == expected


def test_R_REC_2_probability_given_on_create_is_kept(api):
    assert api.deal("D", stage="Proposal", probability=55)["probability"] == 55


def test_R_REC_2_stage_change_by_edit_resets_probability(api):
    deal = api.deal("D", stage="Proposal", probability=55)
    updated = api.patch(f"/deals/{deal['id']}", {"stage": "Negotiation"})
    assert updated["probability"] == 70


def test_R_REC_2_stage_change_by_edit_overrides_the_probability_the_form_sent(api):
    deal = api.deal("D", stage="Proposal")
    updated = api.patch(f"/deals/{deal['id']}", {"stage": "Won", "probability": 12})
    assert updated["probability"] == 100


def test_R_REC_2_probability_only_edit_is_kept_and_adds_no_timeline_entry(api):
    deal = api.deal("D", stage="Proposal")
    updated = api.patch(f"/deals/{deal['id']}", {"probability": 55})
    assert updated["probability"] == 55 and updated["stage"] == "Proposal"
    assert api.get(f"/deals/{deal['id']}")["timeline"] == []


def test_R_REC_2_hand_set_value_survives_edits_that_do_not_change_the_stage(api):
    deal = api.deal("D", stage="Proposal")
    api.patch(f"/deals/{deal['id']}", {"probability": 55})
    api.patch(f"/deals/{deal['id']}", {"name": "Renamed", "stage": "Proposal"})
    assert api.get(f"/deals/{deal['id']}")["probability"] == 55


def test_R_REC_2_probability_must_be_between_0_and_100(api):
    api.request("POST", "/deals", 422, json={"name": "D", "stage": "New", "value_cents": 1, "probability": 101})
    api.request("POST", "/deals", 422, json={"name": "D", "stage": "New", "value_cents": 1, "probability": -1})


def test_R_REC_3_deal_has_expected_revenue(api):
    deal = api.deal("D", stage="Proposal", value_cents=1_000_000)
    assert deal["expected_revenue_cents"] == 400_000


def test_R_REC_4_deal_json_marks_late_deals_using_todays_date(api):
    late = api.deal("Late", stage="Proposal", close_date="2026-03-14")
    on_time = api.deal("On time", stage="Proposal", close_date="2026-03-15")
    won = api.deal("Won", stage="Won", close_date="2026-01-01")
    lost = api.deal("Lost", stage="Lost", close_date="2026-01-01")
    flags = {d["name"]: d["late"] for d in api.get("/deals")}
    assert flags == {"Late": True, "On time": False, "Won": False, "Lost": False}
    assert late["late"] and not on_time["late"] and not won["late"] and not lost["late"]


# ---------- R-PIPE-3: stage-change timeline entries on the form path ----------


def test_R_PIPE_3_form_edit_of_the_stage_adds_a_timeline_entry(api):
    contact = api.contact("A")
    deal = api.deal("D", stage="Proposal", contact_id=contact["id"])
    api.patch(f"/deals/{deal['id']}", {"stage": "Negotiation"})
    [entry] = api.get(f"/deals/{deal['id']}")["timeline"]
    assert entry["description"] == "Moved from Proposal to Negotiation"
    assert entry["kind"] == "stage_change"
    # also on the main contact's timeline
    assert [t["description"] for t in api.get(f"/contacts/{contact['id']}")["timeline"]] == [
        "Moved from Proposal to Negotiation"
    ]


@pytest.mark.parametrize("target", ["Won", "Lost"])
def test_R_PIPE_3_won_and_lost_also_get_entries(api, target):
    deal = api.deal("D", stage="Negotiation")
    api.patch(f"/deals/{deal['id']}", {"stage": target})
    [entry] = api.get(f"/deals/{deal['id']}")["timeline"]
    assert entry["description"] == f"Moved from Negotiation to {target}"


def test_R_PIPE_3_saving_without_changing_the_stage_adds_nothing(api):
    deal = api.deal("D", stage="Proposal")
    api.patch(f"/deals/{deal['id']}", {"name": "New name", "stage": "Proposal"})
    assert api.get(f"/deals/{deal['id']}")["timeline"] == []


def test_R_PIPE_3_stage_change_entries_cannot_be_edited_deleted_or_completed(api):
    deal = api.deal("D", stage="New")
    api.patch(f"/deals/{deal['id']}", {"stage": "Qualified"})
    [entry] = api.get(f"/deals/{deal['id']}")["timeline"]
    api.request("PATCH", f"/activities/{entry['id']}", 409, json={"description": "edited"})
    api.request("DELETE", f"/activities/{entry['id']}", 409)
    api.request("POST", f"/activities/{entry['id']}/done", 409)


def test_won_deal_without_a_close_date_closes_today(api):
    deal = api.deal("D", stage="Negotiation", close_date="2026-06-01")
    won = api.patch(f"/deals/{deal['id']}", {"stage": "Won"})
    assert won["close_date"] == "2026-03-15"
    assert api.deal("Direct win", stage="Won")["close_date"] == "2026-03-15"


# ---------- R-DET-4 to R-DET-6: timeline, activities, follow-ups ----------


def test_R_DET_4_timeline_is_newest_first_and_mixes_activities_and_stage_changes(api):
    contact = api.contact("A")
    deal = api.deal("D", stage="New", contact_id=contact["id"])
    api.activity(deal_id=deal["id"], contact_id=contact["id"], description="old", occurred_at="2026-03-01T09:00:00")
    api.activity(deal_id=deal["id"], contact_id=contact["id"], description="newer", occurred_at="2026-03-10T09:00:00")
    api.patch(f"/deals/{deal['id']}", {"stage": "Qualified"})  # happens "now", 15 March
    texts = [t["description"] for t in api.get(f"/deals/{deal['id']}")["timeline"]]
    assert texts == ["Moved from New to Qualified", "newer", "old"]
    assert [t["description"] for t in api.get(f"/contacts/{contact['id']}")["timeline"]] == texts


def test_R_DET_5_log_edit_and_delete_an_activity(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"], type="call", description="rang", follow_up_date="2026-03-20")
    assert logged["type"] == "call" and logged["follow_up_date"] == "2026-03-20" and logged["done"] is False
    edited = api.patch(f"/activities/{logged['id']}", {"description": "rang twice", "type": "email"})
    assert edited["description"] == "rang twice" and edited["type"] == "email"
    api.delete(f"/activities/{logged['id']}")
    assert api.get(f"/contacts/{contact['id']}")["timeline"] == []


def test_R_DET_5_activity_defaults_to_now_when_no_time_is_given(api):
    contact = api.contact("A")
    assert api.activity(contact_id=contact["id"])["occurred_at"] == "2026-03-15T10:30:00"


def test_R_DET_5_activity_cannot_lose_both_its_contact_and_deal(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"])
    api.request("PATCH", f"/activities/{logged['id']}", 422, json={"contact_id": None})


def test_R_DET_6_follow_up_can_be_marked_done_and_undone(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"], follow_up_date="2026-03-20")
    done = api.post(f"/activities/{logged['id']}/done", expect=200)
    assert done["done"] is True
    undone = api.delete(f"/activities/{logged['id']}/done", expect=200)
    assert undone["done"] is False


def test_R_DET_6_activity_without_a_follow_up_cannot_be_marked_done(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"])
    api.request("POST", f"/activities/{logged['id']}/done", 409)


def test_R_DET_6_removing_the_follow_up_date_resets_done(api):
    contact = api.contact("A")
    logged = api.activity(contact_id=contact["id"], follow_up_date="2026-03-20")
    api.post(f"/activities/{logged['id']}/done", expect=200)
    cleared = api.patch(f"/activities/{logged['id']}", {"follow_up_date": None})
    assert cleared["follow_up_date"] is None and cleared["done"] is False
