"""Search across organizations, contacts and deals (R-SRCH-*)."""

import pytest
from fastapi.testclient import TestClient

NOTHING = {"organizations": [], "contacts": [], "deals": []}


def search(api, text: str) -> dict:
    return api.get("/search", params={"q": text})


def names(results: dict) -> dict:
    return {kind: [hit["name"] for hit in hits] for kind, hits in results.items()}


def test_R_SRCH_1_part_of_a_name_in_any_case_finds_each_kind(api):
    org = api.org("Northwind Traders")
    contact = api.contact("Wanda Windsor")
    deal = api.deal("Windows renewal")
    api.org("Unrelated")
    assert search(api, "  wIND ") == {
        "organizations": [{"id": org["id"], "name": "Northwind Traders"}],
        "contacts": [{"id": contact["id"], "name": "Wanda Windsor"}],
        "deals": [{"id": deal["id"], "name": "Windows renewal"}],
    }


@pytest.mark.parametrize("typed", ["éLODIE", "özgÜr", "ØST"])
def test_R_SRCH_1_case_is_ignored_for_accented_letters_too(api, typed):
    api.contact("Élodie Özgür-Øst")
    assert names(search(api, typed))["contacts"] == ["Élodie Özgür-Øst"]


def test_R_SRCH_2_at_most_eight_of_each_sorted_by_name(api):
    for letter in "jihgfedcba":
        api.org(f"{letter.upper() if letter in 'aci' else letter} Co")
    found = names(search(api, "co"))["organizations"]
    assert found == ["A Co", "b Co", "C Co", "d Co", "e Co", "f Co", "g Co", "h Co"]


@pytest.mark.parametrize("typed", ["%", "_", "0% o", "/"])
def test_R_SRCH_4_wildcard_characters_are_plain_characters(api, typed):
    api.org("100% organic_food / co")
    api.org("Plain Name")
    assert names(search(api, typed))["organizations"] == ["100% organic_food / co"]


@pytest.mark.parametrize("typed", ["", "   "])
def test_R_SRCH_4_blank_finds_nothing(seeded, typed):
    assert search(seeded, typed) == NOTHING
    assert seeded.get("/search") == NOTHING


def test_R_AUTH_1_search_needs_sign_in(api):
    assert TestClient(api.app).get("/api/search?q=a").status_code == 401
