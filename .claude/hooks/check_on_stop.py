"""Stop hook: run the quick checks when the agent finishes a turn.

A failure exits with code 2, which sends the output back to the agent instead of letting it stop. On the
next stop Claude Code sets stop_hook_active, and the hook lets the agent stop, so it cannot loop.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

PROJECT = Path(__file__).parents[2]
# Enough of the end of the output to show what failed.
TAIL = 8000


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
    result = run_checks()
    if result.returncode == 0:
        return 0
    message = f"npm run check:quick failed. Fix it before finishing.\n\n{result.stdout[-TAIL:]}"
    sys.stderr.buffer.write(message.encode("utf-8"))
    return 2


if __name__ == "__main__":
    sys.exit(main(json.load(sys.stdin)))
