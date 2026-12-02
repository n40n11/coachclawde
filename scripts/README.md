# Scripts

Operator scripts, run by hand from the repo root. Setup steps that use them
are in [`docs/DEPLOYMENT.md`](../docs/DEPLOYMENT.md). `ci/` and `release/`
are run by GitHub Actions (ADR 0015).

## `check-setup.mjs`

Reports the live state of the Supabase project: which env vars are set,
whether the schema is in place, and every account with its onboarding state.
Read-only: it counts rows and lists accounts, and never writes anything.

```sh
node --env-file=.env.local scripts/check-setup.mjs
```

Needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (the service-role key
bypasses Row-Level Security, which is what lets it see every user's rows). It
never prints a key.

## `create-beta-user.mjs`

Creates (or re-passwords) beta accounts. Testers sign in with an email and a
password you hand them, so no email is sent: nothing to rate-limit or land in
spam. Accounts are created already confirmed, so they can sign in at once.

```sh
SUPABASE_URL=https://xxxx.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=eyJ... \
node scripts/create-beta-user.mjs alice@example.com bob@example.com
```

- `--password <pw>`: use this password for every account listed. Without it,
  each account gets a random one.
- `--reset`: if an account already exists, set its password instead of
  skipping it (when a tester loses theirs).

It uses the service-role key and the admin API, which bypass Row-Level
Security: run it locally and never ship that key to the client. Passwords are
printed once, to the terminal, and stored nowhere: copy them before closing it.

## `gen-vapid-keys.mjs`

Prints a fresh VAPID key pair and a ticker secret for rest alerts; DEPLOYMENT.md
→ "Rest-timer alerts" says where each goes.

```sh
node scripts/gen-vapid-keys.mjs
```

Generate keys once per deployment: changing them later silently breaks every
device's subscription until the athlete turns alerts off and on again.

## `gen-icons.ts`

Generates the home-screen / PWA icons and favicon, and the website's icons
(`site/assets`, also used by the README), from the Clawde crab's pixel grid
(`src/lib/crabArt.ts`), so the installed icon always matches the in-app mark.

```sh
npm run gen:icons
```
