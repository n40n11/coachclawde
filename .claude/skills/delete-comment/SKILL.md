---
name: delete-comment
description: Sort the code comments left in the baseline (or in $ARGUMENTS), delete them, and move what's worth keeping into ADRs and issues.
disable-model-invocation: true
---

Comments are banned (ADR 0001, `docs/adr/0001-no-code-comments.md`); the files
that still have some are in `eslint-rules/comment-baseline.json`. This skill
clears them, following `docs/DEVELOPING.md` → Workflow for the branch and PR.

1. **Scope.** `$ARGUMENTS` (paths), else every file in the baseline. Leave
   `supabase/migrations/` alone (applied migrations are never edited). A
   change under `supabase/functions/` makes the next Release wait for an Edge
   Function deploy: include those files only when the user agrees, and say so
   in the PR.
2. **List every comment** with the baseline switched off:
   `npx eslint <files> --rule '{"local/no-comments":["error",{"baseline":{}}]}'`.
   Read each one with the code around it. Done when every reported line has
   been read.
3. **Sort each comment** into exactly one bucket:
   - **Tautology**: says what the code, a name, a type, or `docs/` already
     says.
   - **Stale**: describes code, features or files that no longer exist (check;
     e.g. Run Mode and check-ins are gone).
   - **Excuse**: justifies a shortcut: duplicated state, compatibility code
     for data that no longer exists, "for now", unreviewed values.
   - **Decision record**: a non-obvious *why* someone would otherwise "fix": a
     platform quirk, a safety or privacy rule, a trade-off.
   Script usage (how to run it, its flags) is none of these: it goes in
   `scripts/README.md`.
4. **Act on each bucket.**
   - Tautology, stale: delete.
   - Excuse: delete, and file one GitHub issue per shortcut
     (`docs/agents/issue-tracker.md`, label `needs-triage`) saying what the
     shortcut is, where it lives, and what fixing it means.
   - Decision record: delete, and add it to the ADR in `docs/adr/` that owns
     that decision (read the list first), or write a new numbered ADR in the
     same short format: what was decided and why, then consequences.
   A comment that marked an empty `catch` needs nothing: empty catches are
   allowed. Keep tool directives (`eslint-disable…`, `@ts-expect-error`,
   `/// <reference>`); the rule already ignores them.
5. **Check.** `npm run lint:comments-baseline`, then `npm run lint`,
   `npm run build` and `npm test`, all green. Done when the baseline has no
   entry for any file in scope and every comment from step 2 has a bucket.
6. **PR** labelled `internal`, its body a table of comments per bucket with
   the ADRs and issues they went to, and the lines removed.
