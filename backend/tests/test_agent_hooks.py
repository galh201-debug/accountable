"""The coding agent's hooks: .env protection and the checks at the end of a turn."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

HOOKS = Path(__file__).parents[2] / ".claude" / "hooks"


def run_protect_env(tool_input):
    payload = json.dumps({"tool_input": tool_input})
    command = [sys.executable, str(HOOKS / "protect_env.py")]
    return subprocess.run(command, input=payload, capture_output=True, text=True, check=False).returncode


@pytest.mark.parametrize(
    "tool_input",
    [
        {"file_path": ".env"},
        {"file_path": "C:\\project\\.ENV"},
        {"file_path": "/project/.env::$DATA"},
        {"notebook_path": "/project/.env"},
        {"command": "echo KEY=1 >> .env"},
        {"command": "Set-Content -Path '.\\.env' -Value x"},
        {"command": "cp .env.example .env"},
    ],
)
def test_blocks_edits_to_env(tool_input):
    assert run_protect_env(tool_input) == 2


@pytest.mark.parametrize(
    "tool_input",
    [
        {"file_path": "/project/.env.example"},
        {"file_path": "/project/backend/app/main.py"},
        {"command": "node -e 'console.log(process.env.PATH)'"},
        {"command": "cat .env.example"},
    ],
)
def test_allows_everything_else(tool_input):
    assert run_protect_env(tool_input) == 0


@pytest.fixture
def repo(tmp_path):
    """A small git repository for the stop hook to look at, never the real project."""
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    (tmp_path / "app.py").write_text("print('hi')\n")
    return tmp_path


@pytest.fixture
def stop_hook(repo, monkeypatch):
    spec = importlib.util.spec_from_file_location("check_on_stop", HOOKS / "check_on_stop.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(module, "PROJECT", repo)
    return module


class Checks:
    """Stands in for npm run check:quick, and counts how often it was run."""

    def __init__(self, hook, monkeypatch, code=0):
        self.runs, self.code = 0, code
        monkeypatch.setattr(hook, "run_checks", self.run)

    def run(self):
        self.runs += 1
        return subprocess.CompletedProcess([], self.code, stdout="lint: something is wrong")


@pytest.mark.parametrize(("check_result", "hook_result"), [(0, 0), (1, 2)])
def test_stop_hook_blocks_only_on_failure(stop_hook, monkeypatch, capsysbinary, check_result, hook_result):
    Checks(stop_hook, monkeypatch, check_result)
    assert stop_hook.main({"stop_hook_active": False}) == hook_result
    assert (b"something is wrong" in capsysbinary.readouterr().err) == (hook_result == 2)


def test_stop_hook_lets_the_second_stop_through(stop_hook, monkeypatch):
    checks = Checks(stop_hook, monkeypatch, 1)
    assert stop_hook.main({"stop_hook_active": True}) == 0
    assert checks.runs == 0


def test_stop_hook_skips_a_turn_that_changed_nothing(stop_hook, monkeypatch):
    checks = Checks(stop_hook, monkeypatch)
    assert [stop_hook.main({}) for _ in range(3)] == [0, 0, 0]
    assert checks.runs == 1


@pytest.mark.parametrize(
    "change",
    [
        lambda repo: (repo / "app.py").write_text("print('changed')\n"),
        lambda repo: (repo / "new.py").write_text("x = 1\n"),
        lambda repo: (repo / "app.py").unlink(),
    ],
    ids=["an edit", "a new file", "a deleted file"],
)
def test_stop_hook_checks_again_after_a_change(stop_hook, monkeypatch, repo, change):
    checks = Checks(stop_hook, monkeypatch)
    stop_hook.main({})
    change(repo)
    stop_hook.main({})
    assert checks.runs == 2


def test_stop_hook_ignores_ignored_files_and_keeps_checking_after_a_failure(stop_hook, monkeypatch, repo):
    (repo / ".gitignore").write_text("scratch.txt\n")
    checks = Checks(stop_hook, monkeypatch)
    stop_hook.main({})
    (repo / "scratch.txt").write_text("not part of the project")
    stop_hook.main({})
    assert checks.runs == 1
    checks.code = 1
    (repo / "app.py").write_text("print('broken')\n")
    assert [stop_hook.main({}), stop_hook.main({})] == [2, 2]
    assert checks.runs == 3


def test_stop_hook_skips_while_another_check_runs_and_checks_next_time(stop_hook, monkeypatch):
    checks = Checks(stop_hook, monkeypatch, stop_hook.BUSY)
    assert stop_hook.main({}) == 0
    checks.code = 0
    assert stop_hook.main({}) == 0
    assert checks.runs == 2  # the skipped stop left no stamp


def test_stop_hook_asks_the_lock_to_skip_rather_than_wait(stop_hook, monkeypatch):
    seen = {}

    def fake_run(*_args, **kwargs):
        seen.update(kwargs["env"])
        return subprocess.CompletedProcess([], 0, stdout="")

    monkeypatch.setattr(stop_hook.subprocess, "run", fake_run)
    stop_hook.run_checks()
    assert seen["ACCOUNTABLE_SKIP_IF_BUSY"] == "1"
