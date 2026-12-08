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
def stop_hook():
    spec = importlib.util.spec_from_file_location("check_on_stop", HOOKS / "check_on_stop.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def checks_that_exit(code):
    return lambda: subprocess.CompletedProcess([], code, stdout="lint: something is wrong")


@pytest.mark.parametrize(("check_result", "hook_result"), [(0, 0), (1, 2)])
def test_stop_hook_blocks_only_on_failure(stop_hook, monkeypatch, capsysbinary, check_result, hook_result):
    monkeypatch.setattr(stop_hook, "run_checks", checks_that_exit(check_result))
    assert stop_hook.main({"stop_hook_active": False}) == hook_result
    assert (b"something is wrong" in capsysbinary.readouterr().err) == (hook_result == 2)


def test_stop_hook_lets_the_second_stop_through(stop_hook, monkeypatch):
    monkeypatch.setattr(stop_hook, "run_checks", lambda: pytest.fail("the checks must not run again"))
    assert stop_hook.main({"stop_hook_active": True}) == 0
