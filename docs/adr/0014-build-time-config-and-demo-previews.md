# Build-time config, and previews that can't touch production

Configuration is read at build time in `vite.config.ts`. Vite only inlines
`VITE_`-prefixed variables, but the Supabase Vercel integration injects
unprefixed (and Next-flavoured) names, so the config loads *all* env and
exposes each value under the `VITE_` name the app reads, whichever source it
came from. The app then works once the integration is installed, with no
hand-made aliases.

## Consequences

- **Previews run in demo mode.** Vercel preview builds (every PR, anything
  off the production branch) build in local mode with demo data, so trying a
  PR can never touch the production database. Sign-in and sync can only be
  tried in production.
- **Secrets stay out of the public repo**, including the testers' WhatsApp
  invite: anyone with the link could join and see testers' phone numbers.
- **Magic-link sign-in** stays wired up but hidden unless
  `VITE_ENABLE_MAGIC_LINK` is `'true'`: Supabase's built-in mailer allows only a
  couple of messages an hour, so the button would mostly promise an email that
  never arrives. Beta accounts get passwords from `create-beta-user.mjs`.
- **Auth errors.** Supabase `AuthError`s stringify to `"{}"` (message and
  stack are non-enumerable), so the login screen digs out the fields itself.
  `/login` sits outside `RequireAuth`, so it redirects on `user` itself;
  otherwise a successful sign-in would just re-render the form.
- **One smoke test** (`e2e/smoke.e2e.ts`, named so Vitest never picks it up)
  runs a demo build with the clock fixed to a Monday morning, so the demo
  week's first workout is today's whatever day it runs.
