# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what those documents say, with nothing missing and nothing extra. The spec is `docs/spec.md` (summary and index) plus the area files in `docs/specs/`: read the ones the change touches. Check that every area file the change affects is updated in the same change, and that the index in `docs/spec.md` still matches the area files.
- **Standards:** the change follows the coding standards in `docs/STANDARDS.md`.

- **Status:** `docs/STATUS.md` says what this change built, with test counts from a run made after the last edit. Read the whole file: no other section may contradict the branch as it is now.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
