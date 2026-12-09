"""PreToolUse hook: no tool may edit .env.

File tools are blocked by the file's name. A shell command cannot be reliably told apart as reading or
writing, so any command that names .env is blocked. Exit code 2 blocks the call.
"""

import json
import re
import sys
from pathlib import Path

# ".env" as a file name of its own: not ".env.example", "process.env" or ".environment".
NAMES_ENV = re.compile(r"(?<![\w.-])\.env(?![\w.-])", re.IGNORECASE)


def is_env_file(path):
    # Windows reaches the same file through ".ENV", ".env." and ".env::$DATA".
    # Split on both kinds of slash, whatever the system: on Linux, "C:\\project\\.env" is one long name.
    names = (re.split(r"[\\/]", path)[-1], Path(path).resolve().name)
    return any(name.split(":")[0].rstrip(". ").lower() == ".env" for name in names)


def edits_env(tool_input):
    path = tool_input.get("file_path") or tool_input.get("notebook_path")
    if path:
        return is_env_file(path)
    return bool(NAMES_ENV.search(tool_input.get("command", "")))


if __name__ == "__main__":
    if edits_env(json.load(sys.stdin)["tool_input"]):
        print("Blocked: .env holds secrets and only the user edits it. Ask them to make the change.", file=sys.stderr)
        sys.exit(2)
