"""PreToolUse hook for the reviewer subagent: allow only commands that read.

Claude Code sends the tool call as JSON on stdin. Exit code 0 lets the command
run. Exit code 2 blocks it and shows the message on stderr to the agent.
Anything not listed here is blocked.
"""

import json
import sys

COMMANDS = {"cat", "cd", "echo", "git", "grep", "head", "ls", "pwd", "tail", "wc"}
GIT_SUBCOMMANDS = {"blame", "diff", "log", "ls-files", "merge-base", "rev-parse", "show", "status"}
# git options that write a file or start another program. git accepts shortened
# forms such as --outp, so prefixes are rejected too.
GIT_BLOCKED_OPTIONS = ("--output", "--ext-diff")
HARMLESS_REDIRECTS = ("2>/dev/null", "2>&1")


def split_commands(line):
    """Split a shell line into commands, each a list of words, as bash would."""
    commands, words, word, quote = [], [], None, None
    i = 0

    def end_word():
        nonlocal word
        if word is not None:
            words.append(word)
            word = None

    def end_command():
        nonlocal words
        end_word()
        if words:
            commands.append(words)
            words = []

    while i < len(line):
        char = line[i]
        if char in "\r\n":
            raise ValueError("use one line per command")
        if quote == "'":
            if char == "'":
                quote = None
            else:
                word += char
        elif char == "\\":
            word = (word or "") + line[i + 1 : i + 2]
            i += 1
        elif char == "`" or (char == "$" and (quote is None or line[i + 1 : i + 2] in ("(", "{"))):
            raise ValueError("command substitution and variables are not allowed")
        elif quote == '"':
            if char == '"':
                quote = None
            else:
                word += char
        elif char in "'\"":
            quote = char
            word = word or ""
        elif word is None and (redirect := next((r for r in HARMLESS_REDIRECTS if line.startswith(r, i)), None)):
            end = i + len(redirect)
            if line[end : end + 1] not in ("", " ", "|", ";", "&"):
                raise ValueError("redirecting to a file is not allowed")
            i = end - 1
        elif line[i : i + 2] in ("&&", "||"):
            end_command()
            i += 1
        elif char in "|;":
            end_command()
        elif char in "<>&(){}":
            raise ValueError(f"'{char}' is not allowed outside quotes")
        elif char in " \t":
            end_word()
        else:
            word = (word or "") + char
        i += 1

    if quote:
        raise ValueError("unclosed quote")
    end_command()
    return commands


def check(line):
    """Raise ValueError if the line could do anything other than read."""
    for name, *args in split_commands(line):
        if name not in COMMANDS:
            raise ValueError(f"'{name}' is not on the list of reading commands")
        if name != "git":
            continue
        if args[:1] == ["--no-pager"]:
            args = args[1:]
        if args == ["branch", "--show-current"]:
            continue
        if not args or args[0] not in GIT_SUBCOMMANDS:
            raise ValueError(f"only these git commands are allowed: {', '.join(sorted(GIT_SUBCOMMANDS))}")
        for arg in args[1:]:
            option = arg.split("=")[0]
            if len(option) > 3 and any(b.startswith(option) or option.startswith(b) for b in GIT_BLOCKED_OPTIONS):
                raise ValueError(f"git option '{option}' is not allowed")


if __name__ == "__main__":
    try:
        check(json.load(sys.stdin)["tool_input"]["command"])
    except Exception as error:  # when in doubt, block
        print(f"Blocked, the reviewer is read-only: {error}", file=sys.stderr)
        sys.exit(2)
