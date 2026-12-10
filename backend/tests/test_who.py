"""Who added each record and who last changed it (R-WHO-*)."""

import pytest

from backend.tests.conftest import ADA, BEN

ADA_NAME, BEN_NAME = ADA["full_name"], BEN["full_name"]


def who(record: dict) -> tuple[str, str]:
    return record["created_by_name"], record["updated_by_name"]


@pytest.fixture
def ben(api):
    return api.signed_in_as(BEN)


def test_R_WHO_1_new_records_name_who_added_them(api):
    contact = api.contact()
    records = [api.org(), contact, api.deal(), api.activity(contact_id=contact["id"])]
    assert [who(r) for r in records] == [(ADA_NAME, ADA_NAME)] * 4


@pytest.mark.parametrize(
    ("path", "make", "change"),
    [
        ("/organizations", lambda api: api.org(), {"industry": "Retail"}),
        ("/contacts", lambda api: api.contact(), {"phone": "1"}),
        ("/deals", lambda api: api.deal(), {"value_cents": 5}),
    ],
)
def test_R_WHO_2_a_second_persons_edit_changes_only_last_changed(api, ben, path, make, change):
    record = make(api)
    assert who(ben.patch(f"{path}/{record['id']}", change)) == (ADA_NAME, BEN_NAME)
    assert who(api.get(f"{path}/{record['id']}")) == (ADA_NAME, BEN_NAME)
    assert who(api.get(path)[0]) == (ADA_NAME, BEN_NAME)


def test_R_WHO_2_an_edit_with_nothing_in_it_records_nobody(api, ben):
    org = api.org()
    assert who(ben.patch(f"/organizations/{org['id']}", {})) == (ADA_NAME, ADA_NAME)


def test_R_WHO_2_a_drag_records_who_moved_the_card_and_who_wrote_the_entry(api, ben):
    deal = api.deal(stage="New")
    ben.post(f"/deals/{deal['id']}/move", {"stage": "Qualified"}, expect=200)
    moved = api.get(f"/deals/{deal['id']}")
    assert who(moved) == (ADA_NAME, BEN_NAME)
    assert who(moved["timeline"][0]) == (BEN_NAME, BEN_NAME)


def test_R_WHO_3_a_stage_change_by_edit_names_its_author(api, ben):
    deal = api.deal(stage="New")
    ben.patch(f"/deals/{deal['id']}", {"stage": "Won"})
    assert api.get(f"/deals/{deal['id']}")["timeline"][0]["created_by_name"] == BEN_NAME


def test_R_WHO_3_logging_editing_and_marking_done_record_the_right_person(api, ben):
    contact = api.contact()
    logged = api.activity(contact_id=contact["id"], follow_up_date="2026-03-20")
    done = ben.post(f"/activities/{logged['id']}/done", expect=200)
    assert who(done) == (ADA_NAME, BEN_NAME)
    undone = api.request("DELETE", f"/activities/{logged['id']}/done", 200).json()
    assert who(undone) == (ADA_NAME, ADA_NAME)
    assert who(ben.patch(f"/activities/{logged['id']}", {"description": "Later"})) == (ADA_NAME, BEN_NAME)
    assert api.get("/dashboard")["recent_activity"][0]["created_by_name"] == ADA_NAME
    assert api.get("/dashboard")["follow_ups"]["upcoming"][0]["created_by_name"] == ADA_NAME


def test_R_WHO_4_sample_records_say_sample_data(seeded):
    org = seeded.get("/organizations")[0]
    detail = seeded.get(f"/organizations/{org['id']}")
    records = [org, detail, *detail["contacts"], *detail["deals"], *seeded.get("/dashboard")["recent_activity"]]
    assert {name for record in records for name in who(record)} == {"Sample data"}


def test_R_WHO_5_a_name_changed_in_supabase_shows_on_old_records(api):
    org = api.org()
    renamed = api.signed_in_as({**ADA, "full_name": "Ada King"})
    assert who(renamed.get(f"/organizations/{org['id']}")) == ("Ada King", "Ada King")


def test_R_WHO_5_a_person_without_a_name_shows_by_email(api):
    nameless = api.signed_in_as({"sub": "user-cat", "email": "cat@example.com"})
    assert nameless.org()["created_by_name"] == "cat@example.com"
