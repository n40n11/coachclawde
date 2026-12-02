# Updates reach installed apps without interrupting a workout

A Home Screen app on iPhone is usually resumed, not relaunched, so it rarely
checks for a new service worker by itself, and the page on screen keeps
running old code. The app registers the worker itself (`lib/appUpdate`,
`injectRegister: false`), checks on resume, every 30 minutes and when back
online, and reloads only at a safe moment: never mid-workout or in
onboarding, nor while a text field has focus.

## Consequences

- `skipWaiting` is explicit: with `injectRegister` off the plugin would
  otherwise wait for a prompt.
- The manifest `id` is `/`, equal to what browsers computed from `start_url`
  before it was set, so existing installs kept their identity.
- **Stale chunks.** Pages off the workout path load lazily (`lazyPage`). Once a
  new version takes over, the old chunks are gone, but the page on screen may
  still run old code, so a failed chunk load reloads into the new version, at
  most once in a short while so a broken deploy or being offline can't loop.
  Anything a workout needs stays in the entry chunk.
- The framework and Supabase get chunks of their own: they change far less
  often than the app, so an update only re-downloads the app's code.
