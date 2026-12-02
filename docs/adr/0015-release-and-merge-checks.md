# PRs merge on green checks; Release is the sign-off

PRs merge themselves once their checks pass, and the maintainer signs off once
per release instead (`docs/DEVELOPING.md` → Workflow, Releasing).

## Consequences

- **New tests must fail on main.** `tests-fail-on-main` runs the tests a PR
  adds or changes against main's code: at least one must fail there, and no
  newly named test may already pass there ("hollow"), since a new test that
  passes on main can't be checking the PR's change. It relies on GitHub's
  `pull_request` checkout, where `HEAD` is the PR merged into main and
  `HEAD^1` is main.
- **A release is one commit** "Release vX.Y.Z" on `production`, made on top of
  the `main` commit it ships and tagged `vX.Y.Z`. So the last release shipped
  main up to `v<last>^`, and the next ships main's first-parent history since.
