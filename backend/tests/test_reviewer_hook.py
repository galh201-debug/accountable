"""The hook that keeps the reviewer subagent read-only."""

import json
import subprocess
import sys
from pathlib import Path

import pytest

HOOK = Path(__file__).parents[2] / ".claude" / "hooks" / "reviewer_readonly.py"


def run_hook(command):
    payload = json.dumps({"tool_input": {"command": command}})
    return subprocess.run(
        [sys.executable, str(HOOK)], input=payload, capture_output=True, text=True, check=False
    ).returncode


@pytest.mark.parametrize("command", ["git diff main", 'grep "end$" file.txt', "grep 'a$b' file.txt"])
def test_allows_reading(command):
    assert run_hook(command) == 0


@pytest.mark.parametrize(
    "command",
    [
        "rm file.txt",
        "git diff --output=x",
        'echo --output=x; git diff "$_"',
        "git diff --outp\\\nut=x",
    ],
)
def test_blocks_anything_that_could_write(command):
    assert run_hook(command) == 2
