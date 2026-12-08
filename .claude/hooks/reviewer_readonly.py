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


class _LineSplitter:
    """Reads a shell line one piece at a time, collecting words into commands."""

    def __init__(self, line):
        self.line = line
        self.commands = []
        self.words = []
        self.word = None  # None between words, so that '' still counts as a word
        self.quote = None

    def split(self):
        # Checked up front: bash joins "a\<newline>b" into "ab", which could hide a blocked option.
        if "\r" in self.line or "\n" in self.line:
            raise ValueError("use one line per command")
        i = 0
        while i < len(self.line):
            i += self._read(i)
        if self.quote:
            raise ValueError("unclosed quote")
        self._end_command()
        return self.commands

    def _read(self, i):
        """Handle what starts at position i and return how many characters it took."""
        char = self.line[i]
        if self.quote == "'":
            self._read_quoted(char)
            return 1
        if char == "\\":
            self._add(self.line[i + 1 : i + 2])
            return 2
        self._reject_expansion(i)
        if self.quote == '"':
            self._read_quoted(char)
            return 1
        return self._read_unquoted(i)

    def _reject_expansion(self, i):
        char, following = self.line[i], self.line[i + 1 : i + 2]
        # Inside double quotes only a closing "$" is literal: even "$_" can smuggle in a blocked option.
        if char == "`" or (char == "$" and (self.quote is None or following != '"')):
            raise ValueError("command substitution and variables are not allowed")

    def _read_quoted(self, char):
        if char == self.quote:
            self.quote = None
        else:
            self._add(char)

    def _read_unquoted(self, i):
        char = self.line[i]
        if char in "'\"":
            self.quote = char
            self._add("")
        elif self.word is None and (
            redirect := next((r for r in HARMLESS_REDIRECTS if self.line.startswith(r, i)), None)
        ):
            self._check_redirect_ends(i + len(redirect))
            return len(redirect)
        elif self.line[i : i + 2] in ("&&", "||"):
            self._end_command()
            return 2
        elif char in "|;":
            self._end_command()
        elif char in "<>&(){}":
            raise ValueError(f"'{char}' is not allowed outside quotes")
        elif char in " \t":
            self._end_word()
        else:
            self._add(char)
        return 1

    def _check_redirect_ends(self, end):
        """Refuse a longer target that only starts like a harmless one, such as 2>/dev/nullx."""
        if self.line[end : end + 1] not in ("", " ", "|", ";", "&"):
            raise ValueError("redirecting to a file is not allowed")

    def _add(self, text):
        self.word = (self.word or "") + text

    def _end_word(self):
        if self.word is not None:
            self.words.append(self.word)
            self.word = None

    def _end_command(self):
        self._end_word()
        if self.words:
            self.commands.append(self.words)
            self.words = []


def split_commands(line):
    """Split a shell line into commands, each a list of words, as bash would."""
    return _LineSplitter(line).split()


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
        raise SystemExit(2) from error
