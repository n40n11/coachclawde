# No comments in code

Code says what it does through names, types and tests; comments drifted out of
date, repeated the code, or excused shortcuts that then spread. So comments are
banned by lint (`local/no-comments`, in `eslint-rules/`). A *why* that a future
reader needs goes in an ADR here, a known shortcut becomes a GitHub issue, and
how to run a script goes in `scripts/README.md`.

Only tool directives stay: `eslint-disable…`, `@ts-expect-error`,
`/// <reference …>`, `@vite-ignore`, `#__PURE__` and the like.

## Consequences

- **Empty `catch` blocks are allowed** (`no-empty` with `allowEmptyCatch`): an
  empty catch is how code says an error is deliberately ignored, where it used
  to need a `/* ignore */` comment.
- **Ratchet.** Files that still had comments when the rule landed are listed in
  `eslint-rules/comment-baseline.json` with their count. A file may never go
  above its count, and once a file drops below it, lint asks for the baseline to
  be tightened (`npm run lint:comments-baseline`), so the numbers only go down.
  New files start at zero.
- `supabase/functions/` kept its comments in the first pass, since changing
  those files makes the next Release wait for an Edge Function deploy; a
  second pass cleared them, recording their decisions in
  [0004](0004-rest-alerts.md). SQL migrations keep theirs (applied migrations
  are never edited). CSS, YAML,
  shell and HTML comments aren't linted yet.
- `/delete-comment` (`.claude/skills/delete-comment`) repeats the sort:
  tautology and stale comments are deleted, excuses become issues, decisions
  come here.
