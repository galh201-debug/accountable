"""Stop hook: run the quick checks when the agent finishes a turn, if any file changed.

A failure exits with code 2, which sends the output back to the agent instead of letting it stop. On the
next stop Claude Code sets stop_hook_active, and the hook lets the agent stop, so it cannot loop.

A turn that changed nothing since the last passing check is not checked again. "Changed" means the content
of any file git tracks or would add (so not .gitignore'd files). The state is kept inside .git.
"""

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

PROJECT = Path(__file__).parents[2]
# Enough of the end of the output to show what failed.
TAIL = 8000


def git(*args):
    return subprocess.run(["git", *args], cwd=PROJECT, capture_output=True, check=True).stdout


def fingerprint():
    """A hash of the name and content of every file git tracks or would add."""
    digest = hashlib.sha256()
    for name in sorted(git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split(b"\0")):
        path = PROJECT / name.decode("utf-8")
        digest.update(name + b"\0")
        digest.update(path.read_bytes() if path.is_file() else b"<missing>")
    return digest.hexdigest()


def stamp_file():
    return PROJECT / git("rev-parse", "--git-path", "check-quick-passed").decode().strip()


def run_checks():
    return subprocess.run(
        [shutil.which("npm") or "npm", "run", "check:quick"],
        cwd=PROJECT,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def main(payload):
    if payload.get("stop_hook_active"):
        return 0
    stamp, before = stamp_file(), fingerprint()
    if stamp.is_file() and stamp.read_text() == before:
        return 0
    result = run_checks()
    if result.returncode == 0:
        stamp.write_text(before)
        return 0
    stamp.unlink(missing_ok=True)
    message = f"npm run check:quick failed. Fix it before finishing.\n\n{result.stdout[-TAIL:]}"
    sys.stderr.buffer.write(message.encode("utf-8"))
    return 2


if __name__ == "__main__":
    sys.exit(main(json.load(sys.stdin)))
