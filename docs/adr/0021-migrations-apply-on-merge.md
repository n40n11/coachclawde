# Database migrations apply on merge, tracked by file name

Migrations in `supabase/migrations/` used to be applied by hand: Claude ran
each file through the Supabase connector when asked, and Release waited for a
ticked box. Now `.github/workflows/migrations.yml` applies them when a merge
to `main` touches that folder (`scripts/migrations/apply.mjs`, pure rules in
`scripts/migrations/plan.mjs`).

## Why on merge, not at Release

Migrations only add (DEVELOPING.md → Releasing), so production code keeps
working against a newer schema. Applying on merge means the database is ready
before Release, and the maintainer's hand-merge of a migration PR (they are
held from auto-merge) is the one sign-off. Release now only checks that the
last Apply migrations run on `main` succeeded. Edge Functions are still
deployed by hand.

## Why not `supabase db push`

The production history (`supabase_migrations.schema_migrations`) records
0007 onwards under timestamp versions written by the connector's
`apply_migration`, and has no rows for 0001–0006, which were pasted into the
SQL editor. `db push` matches on version, so it would try to re-run all of
them. The script matches on **name** instead and writes the same kind of row
(`version` a UTC timestamp, one second apart within a run; `name`;
`statements`), so history written either way stays consistent.

- Files numbered up to `BASELINE` (`0006`) count as applied.
- A new file numbered below an already-applied one is refused, not silently
  skipped or run out of order.
- Each migration and its history row run in one `psql --single-transaction`,
  so a failure leaves nothing half-applied; the run stops there.

## Connection

The workflow needs `SUPABASE_DB_URL`, the **session pooler** connection
string: the direct host is IPv6 only and GitHub's runners are IPv4.
