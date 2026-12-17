"""scripts/one-check.mjs: two checks never run at once (they share the coverage folders and test ports)."""

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "one-check.mjs"
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(NODE is None, reason="needs node")


@pytest.fixture
def repo(tmp_path):
    subprocess.run(["git", "init", "-q"], cwd=tmp_path, check=True)
    return tmp_path


def lock_file(repo: Path) -> Path:
    return repo / ".git" / "check-running.lock"


def one_check(repo: Path, command: str, **env) -> subprocess.CompletedProcess:
    clean = {k: v for k, v in os.environ.items() if k not in ("ACCOUNTABLE_CHECK_LOCK", "ACCOUNTABLE_SKIP_IF_BUSY")}
    return subprocess.run(
        [NODE or "node", str(SCRIPT), command],
        cwd=repo,
        env={**clean, **env},
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )


def hold(repo: Path, pid: int) -> None:
    lock_file(repo).write_text(json.dumps({"pid": pid, "command": "npm run check", "since": "now"}))


def finished_pid() -> int:
    """The id of a process that has stopped."""
    process = subprocess.Popen([NODE or "node", "-e", "0"])
    process.wait()
    return process.pid


def test_runs_the_command_passes_its_exit_code_and_frees_the_lock(repo):
    result = one_check(repo, "echo ran && exit 3")
    assert result.returncode == 3 and "ran" in result.stdout
    assert not lock_file(repo).exists()


def test_skips_when_another_check_holds_the_lock_and_skipping_is_asked(repo):
    hold(repo, os.getpid())  # this test's own process: alive
    result = one_check(repo, "echo ran", ACCOUNTABLE_SKIP_IF_BUSY="1")
    assert result.returncode == 75
    assert "ran" not in result.stdout and "another check is running" in result.stdout
    assert json.loads(lock_file(repo).read_text())["pid"] == os.getpid()  # still the other check's


def test_takes_over_a_lock_left_by_a_check_that_stopped(repo):
    hold(repo, finished_pid())
    result = one_check(repo, "echo ran", ACCOUNTABLE_SKIP_IF_BUSY="1")
    assert result.returncode == 0 and "ran" in result.stdout
    assert not lock_file(repo).exists()


def test_a_command_inside_a_check_runs_under_its_lock(repo):
    hold(repo, os.getpid())
    result = one_check(repo, "echo ran", ACCOUNTABLE_CHECK_LOCK=str(os.getpid()), ACCOUNTABLE_SKIP_IF_BUSY="1")
    assert result.returncode == 0 and "ran" in result.stdout
