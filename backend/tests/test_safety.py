import json
from pathlib import Path

import pytest

from backend.app import db

ROOT = Path(__file__).resolve().parents[2]


def test_R_RUN_6_tests_never_point_at_the_normal_database(api):
    used = Path(api.app.state.database.database).resolve()
    assert used != db.DEFAULT_DB_PATH.resolve()
    assert db.DEFAULT_DB_PATH.resolve() not in used.parents
    # Even asking for the normal file explicitly is refused while tests run.
    with pytest.raises(RuntimeError):
        db.resolve_db_path(db.DEFAULT_DB_PATH)


def test_R_RUN_6_each_test_gets_a_fresh_database(make_api):
    first = make_api()
    first.org("Only in the first")
    second = make_api()
    assert second.get("/organizations") == []


def test_R_RUN_2_npm_test_runs_all_three_layers():
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    test = scripts["test"]
    assert "test:backend" in test and "test:frontend" in test and "test:e2e" in test
    assert "pytest" in scripts["test:backend"]
    frontend_scripts = json.loads((ROOT / "frontend" / "package.json").read_text())["scripts"]
    assert "--workspace frontend" in scripts["test:frontend"]
    assert "vitest" in frontend_scripts["test"]
    assert "playwright" in scripts["test:e2e"]


def test_R_RUN_4_scripts_use_no_shell_specific_syntax():
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    for name, command in scripts.items():
        for banned in ("export ", "set ", "$(", "rm ", "cp ", "&& export", "%"):
            assert banned not in command, f"script {name!r} uses {banned!r}"
