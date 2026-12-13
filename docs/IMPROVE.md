# Improve the harness

Run this at Deploy, after the review fixes and before the merge. Leave the commits to the person.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Write each one as a line in `docs/changes/<branch name>/improve.md` (add to it if it already exists), so the next change can see whether it has happened before. Read the `improve.md` of earlier changes too.
2. For a mistake that has happened twice (in this change or an earlier `improve.md`), add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. A mistake seen once is only logged.
3. Remove anything out of date. Always check the test counts and dates in `docs/STATUS.md` against a fresh run, and that the commands in AGENTS.md still exist in `package.json`. Check that no app or test server is still listening on its port. Read all of `docs/STATUS.md`, not only this change's section. For everything the change deleted, renamed or moved, search the repo for mentions of it, and tell the person where a moved control went.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.
