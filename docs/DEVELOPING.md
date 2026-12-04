# Developing Coach Clawde (code changes)

This guide is for when you're asked to **change the app's code**. It is kept
out of `CLAUDE.md` on purpose: most requests to this repo are workout-plan
generation, which needs none of this. Read this file only when a task actually
touches the app code.

## Workflow

The maintainer asks for changes in chat and signs off once per release, not
once per PR: merging to `main` ships nothing to testers (see Releasing), so
PRs merge themselves when their checks pass, and the maintainer looks at
`main`'s preview on their phone before pressing Release.

1. **Ask.** A request arrives in chat (a brain-dump is fine). Claude may keep
   the work as GitHub issues, its own queue (`/backlog` turns a dump into
   issues), but the maintainer never has to read or write them.
2. **Small PRs, one at a time.** Branch from an up-to-date `main`. Keep each PR
   reviewable: under ~300 lines of non-test code, or split it. When two
   changes touch the same code, merge one before starting the other, so PRs
   never conflict. `/build-issue <number>` runs steps 2–6.
3. **Thin components.** Behaviour (calculations, what gets saved, prompt text,
   timer and set rules) lives in `src/lib` as plain functions; components call
   them and handle only layout and events. This is what keeps behaviour
   testable without a browser.
4. **Tests first.** Each behavioural change gets a test written before the
   code. It must go **red on an assertion** (not a missing import: stub the
   function first), then green once the code is written. Name tests as
   sentences about behaviour ("skips the rest timer after the last set").
   Look and feel has no automated test; the maintainer checks it on their
   phone.
5. **Labels and PR body.** Exactly one of `feature` (a tester would notice
   something new or a changed way of doing things), `fix` (something that
   should have worked now does) or `internal` (nothing visible changed); the
   Release workflow picks the version from them. Add `manual-test` when the
   PR adds no tests because it only changes the UI. Fill in
   `.github/pull_request_template.md`.
6. **Auto-merge.** Open the PR as a draft with its labels
   (`gh pr create --draft --label fix`), mark it ready (`gh pr ready`), then
   turn on auto-merge (`gh pr merge <n> --auto --merge`). The label checks
   skip drafts, so they first run with the labels on. GitHub merges the PR
   once these are green (branch protection on `main`, admins included), then
   deletes the branch:
   - **check** (`ci.yml`): lint, tests, build.
   - **New tests fail on main** (`tests-fail-on-main.yml`): the PR's new and
     changed tests run against `main`'s code. At least one must fail there,
     and no newly named test may already pass there. Skipped for
     `manual-test` and `internal`.
   - **Release label** (`pr-body.yml`): exactly one release label.
   - **Smoke test** (`smoke.yml`): `npm run smoke`, below. A PR that
     changes what a screen shows updates `e2e/smoke.e2e.ts` in the same PR.

   Their rules live in `scripts/ci/prChecks.mjs`, tested in
   `prChecks.test.mjs`. A failed or cancelled run of a required check blocks
   the merge even after a later run passes, so never cancel these runs; if a
   check fails for real, fix it with a new commit on the branch (its checks
   start clean).

   A PR that only changes docs (`.md` files and `docs/`) skips the lint,
   tests, build, smoke test and "New tests fail on main" (rule: `docsOnly`
   in `scripts/ci/prChecks.mjs`); it still needs its release label.

   **Hold** (no auto-merge; the maintainer reads it and merges by hand) when
   the maintainer asks, and for database migrations.
7. **Report.** After the merge, tell the maintainer in plain words what
   changed and how to try it on `main`'s preview
   (`coach-claude-git-main-natecode.vercel.app`). Use an
   [account preview](DEPLOYMENT.md#account-previews) for sign-in or sync changes.

Issues use the conventions in `docs/agents/` (`issue-tracker.md`,
`triage-labels.md`); `domain.md` covers `GLOSSARY.md` and `docs/adr/` once
they exist.

## Stack

React 19 + TypeScript + Vite 8, Tailwind CSS v4 (config is CSS-first in
`src/index.css` — there is **no** `tailwind.config.js`), Zustand (with `persist`)
for state, React Router 7, `lucide-react` icons, `date-fns`. Ships as an
installable PWA via `vite-plugin-pwa` (`registerType: 'autoUpdate'`).

**Backend:** Supabase provides Postgres + auth (email + password and magic-link;
Google is wired in `AuthProvider` but not yet surfaced in the UI) + Row-Level
Security. The app talks to it directly with
`@supabase/supabase-js` from the browser. The only server code is one Edge
Function, `supabase/functions/rest-alarm` (rest-timer push notifications). Requires
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`; when those are absent the app runs
in offline single-user "local mode" (no login), so `npm run dev` works without a
backend. **Vercel preview builds** run in local mode by default, seeded
with a demo lifter six weeks into a program (`lib/demoData`); `?demo=reset`
starts the demo over, and `VITE_DEMO_DATA=true` does the same locally.
See [`DEPLOYMENT.md`](DEPLOYMENT.md) for account preview setup and the DB schema in
`supabase/migrations/`.

**Accounts:** Supabase is the only backend. Testers sign in with an email and
password provisioned by an operator via `scripts/create-beta-user.mjs`, or
create their own from the login screen. Sign-in, sign-up and "Forgot
password?" emails carry an 8-digit code the athlete types into
`components/auth/EmailCodeForm` (rules in `lib/emailCode`,
`verifyEmailCode` / `resendEmailCode` in `AuthProvider`; ADR 0023), so the
Home Screen app never hands off to the browser. A reset code, like a reset or
invite link, opens `SetPassword` (ADR 0016, `lib/authLink`).
Email-code sign-in is fully wired (`signInWithEmail`, and the `magic-link` mode
in `Login.tsx`) but **hidden unless `VITE_ENABLE_MAGIC_LINK` is `'true'`** — it
needs working SMTP, which a free Supabase project doesn't have. The flag is
resolved in `vite.config.ts` alongside the Supabase credentials and typed in
`src/vite-env.d.ts`; with it unset the whole branch is dead code and drops out
of the bundle.

## Commands

- `npm run dev` — local dev server (HMR).
- `npm run lint` — ESLint. Must pass clean.
- `npm run build` — `tsc -b && vite build`. **This is the only typecheck gate**
  (there is no separate `typecheck` script).
- `npm test` — Vitest, for the pure logic in `src/lib` and the Edge Function in
  `supabase/functions` (`*.test.ts` next to the module). Tests run in Node;
  there are no component tests. Run one file with `npx vitest run <path>`.
- `npm run smoke` — the one Playwright test (`e2e/smoke.e2e.ts`): a
  demo-mode build on a phone-sized Chromium loads, shows Home and opens a
  workout with no console errors. It runs in CI (`smoke.yml` on every PR,
  where it's a required check, and on every merge to `main`; and in Release
  before shipping), so it's left out of the pre-push checks below, but run
  it locally when a change touches a screen it visits. Add to it only for a failure that would blank the
  whole app; everything else is a unit test or a phone check.

**Before pushing any code change, run `npm run lint`, `npm run build` and
`npm test` and make sure all three are green.** CI (`.github/workflows/ci.yml`)
runs the same three on every PR, alongside the merge checks above. On Claude Code on the web,
`.claude/hooks/session-start.sh` installs dependencies at session start, so these
work out of the box.

## Releasing

Merging to `main` ships nothing to testers: `main` deploys to its Vercel
preview (demo data by default). Testers get the `production` branch, which
only the **Release** workflow moves (Actions → Release → Run workflow, on
`main`; "Dry run", the default, only reports what would ship). It:

1. Takes everything merged to `main` since the last release. The version
   comes from those PRs' labels: any `feature`, or a database migration →
   minor (0.3.0 → 0.4.0); otherwise patch (0.3.0 → 0.3.1). The app is in
   beta, so versions are `0.x.y`; `1.0.0` is the maintainer's call at public
   launch. Rules: `scripts/release/plan.mjs`.
2. Stops if the release includes database changes (`supabase/migrations/`)
   and the last **Apply migrations** run on `main` didn't succeed, or Edge
   Function changes (`supabase/functions/`) not yet marked deployed. Claude
   deploys those through the Supabase connector when the maintainer asks
   (`deploy_edge_function` for `rest-alarm`, JWT verification off), then the
   maintainer re-runs Release with "Edge Function changes deployed" ticked.
3. Runs the smoke test on what's about to ship; a failure stops the release.
4. Commits "Release vX.Y.Z" (the version stamp) on top of `main`, tags it
   `vX.Y.Z`, and force-moves `production` there; Vercel deploys it.

So `package.json` on `main` says `0.0.0-dev` (Settings shows that on
previews); only release commits carry a real version. There are no release
notes: the merged PRs are the history. **Migrations only add** (new tables,
columns, policies): rename or drop something only in a later release than
the one that stops using it, since installed apps run the old code for a
while. One-time setup: `DEPLOYMENT.md` §8.

**Migrations apply on merge.** `.github/workflows/migrations.yml` runs when a
merge to `main` touches `supabase/migrations/` and applies every new file to
the production database (`scripts/migrations/apply.mjs`), each in its own
transaction with its row in `supabase_migrations.schema_migrations`, matched
by file name. Production gets the schema before the code that uses it ships,
which is safe because migrations only add. Number a new migration after the
newest one (the run refuses one numbered below an applied migration). A
failed run rolls that migration back and stops; fix it in a new PR, or re-run
Apply migrations from Actions. Don't apply migrations by hand any more: one
applied under a different name would run twice.

**How updates reach installed apps.** The service worker is registered in
code (`lib/appUpdate`, with `injectRegister: false`), not by the plugin's
injected script. It checks for a new version whenever the app returns to the
foreground (iPhone Home Screen apps are resumed, not relaunched, so `load`
rarely fires), every 30 minutes, and when back online. A new worker takes
over at once (`skipWaiting` + `clientsClaim`), and the page reloads at a safe
moment: immediately on most screens, but never on `/session/*` or `/onboarding`,
or while a text field has focus. There it waits for the next
navigation or for the app going into the background. `vercel.json` sends
`no-cache` for `/`, `/index.html`, `/sw.js` and the manifest so a deploy is
always seen, and caches the hashed `/assets/*` forever.

## Where things live

**Graphify** (the claude.ai connector) has this repo indexed as
`n40n11/coachclawde`, rebuilt on every merge to `main`. For questions about
the code's structure (where a symbol is defined, who calls it, what a change
would affect, which tests cover it) use its tools (`graphify_find`,
`graphify_callers`, `graphify_impact`, `graphify_tests_for`) before grepping.
Its answers describe the commit they report as `commitSha`; on a branch, read
the current file for anything changed since. Use plain text search for
strings, config and docs. The map below covers what the graph can't: why
things are the way they are.

- `src/lib/friends` owns invite links, pending joins, requests and profile reads.
  Migration `0012_friend_links_and_profiles.sql` enforces who can see each part
  of a profile (`0018` adds its workout count). `pages/Athlete` is the
  profile: counts, the add/accept button, and the athlete's shared posts or a
  hidden feed (rules in `lib/athleteProfile`); `pages/AthleteFriends` lists
  their friends, mutual first. See [ADR 0021](adr/0021-friend-profile-visibility.md).
  A link opens `/join/:code` (`pages/Join`, outside sign-in), which saves the
  code as a pending join and, signed out, shows sign-up as "Join Bob on Coach
  Clawde". `hooks/usePendingJoin` (in `MainApp`, so after sign-in and
  onboarding) accepts it and opens the feed. "Invite a friend" (in the Add
  friends sheet and the wide top bar) shares the link (`shareInvite`: share
  sheet, else copy; `hooks/useInviteLink`).
  iPhones always open links in Safari, never the Home Screen app, and Safari
  can't tell whether the app is installed. So the Home Screen app marks the
  account (`home_screen_app` in Supabase user metadata, via
  `hooks/useHomeScreenRecord`; no migration), and after a join in Safari the
  feed tells such athletes to carry on in the Home Screen app (`lib/homeScreen`).
- **Avatars and exercise ratings:** `lib/avatarArt` draws the Coach Clawde
  character from the icon's pixel grid with a headband colour and a face
  (neutral for avatars, one per rating). `components/avatar/Avatar` is the
  profile picture for any account id; `lib/headbandCache` (pure, tested)
  batches and caches headband reads, wired to Supabase in `lib/headbands`
  (`profiles.headband`, migration `0014`, ADR 0021). `HeadbandPicker` is the
  Settings section. `lib/exerciseFeel` reads per-exercise ratings
  (`LoggedExercise.feel`) apart from old session-wide `feelings` (ADR 0008);
  `components/feel` has the input and readout. Mounting notes:
  `docs/next-update/contracts/04.md`.
- `src/types/index.ts` — **single source of truth** for all data shapes
  (`WeekPlan`, `PlannedSession`, `LoggedSession`, etc.). The schema documented in
  `CLAUDE.md` mirrors these types; if you change one, update the other so the two
  stay in sync.
- `src/store/useAppStore.ts` — main Zustand store (profile, week plans, logged
  sessions, active session, rest timer). Persisted to `localStorage` under
  `coach-clawde-store` via `partialize` (the active session id is not
  persisted; the rest timer and set clock are, so a rest carries on when the
  app is reopened) — this is the offline working cache; Supabase is the source of
  truth. `src/store/useSettingsStore.ts` — per-device settings: sync status,
  display units, rest alerts and the minimised rest timer.
- `src/auth/` — `AuthProvider` (Supabase session + `useAuth()`), `RequireAuth`
  (route guard that pulls the signed-in user's data on sign-in and resets the
  store on sign-out). `src/pages/Login.tsx` is the sign-in screen.
- `src/pages/` — one component per tab (`Home`, `WeekPlanner`, `Session`,
  `Progress`, `History`, `Settings`), wired in `src/App.tsx` (every page but
  `Home` and `Session` loads on first visit via `lib/lazyPage`; keep anything
  a workout needs out of lazy chunks, see `WEB-AUDIT.md`) inside `AppShell`
  (below).
  Edge offsets come from the layout tokens in `src/index.css` (`--safe-*`,
  `--tabbar-*`): use `pb-tabbar` / `pb-edge` / `pt-safe` /
  `px-safe` instead of hardcoding `pb-24`-style guesses. See `docs/DEVICE-FIT.md`.
- **Device-fit conventions** (see `docs/DEVICE-FIT.md`): new sheets use the
  shared `BottomSheet` (keyboard-aware, safe-area padded). Any other overlay
  calls `hooks/useModal` on its panel (`tabIndex={-1}`): focus in, the rest
  `inert`, Escape, focus back afterwards. Messages that appear after an
  action go in an always-present `role="status"` / `role="alert"` container. Text fields use
  `text-base` (16 px; smaller makes iOS zoom in on focus). Use `text-2xs`, not
  `text-[10px]`. Nested rounded boxes use `rounded-nested` with the parent's
  `--nest-radius` / `--nest-inset`. Row layouts that must survive large text
  sizes reflow with a `@container` + `@max-[17rem]:` variant.
  `Onboarding` is the first-run flow: one short form of basics
  (`lib/basicOnboarding` turns it into the GoalProfile and legacy fields),
  then a finish screen. An onboarded athlete opening it gets the same form
  pre-filled. Athletes from builds before goals existed are sent to it once
  (`needsBasicsForm`, checked by `RequireOnboarded` in `App.tsx`).
  Weekly check-ins were removed (#25): `/check-in` goes to Home, and the
  `check_ins` table is left as it is. When the block ends, Home's "Start the
  next block" restarts it (`nextBlockProgram` in `lib/programProgress`).
- `components/layout/BetaBanner` — the blue strip at the top of the main
  screens linking beta testers to the WhatsApp group (hidden mid-task:
  `showsBetaBanner` in `lib/appShell`). The invite link is build-time config
  (`VITE_BETA_FEEDBACK_URL`, read in `lib/betaFeedback`), never source, and
  the banner is hidden when it's unset.
- **App shell** (`components/layout/AppShell`, rules in `lib/appShell`): one
  frame for every signed-in screen. Phones get `BottomNav`; from 48rem the
  left rail (mini profile, Feed / Progress / Recovery / Past Activities,
  Workout) and a top bar (username search, invite, Notifications, Settings);
  from 64rem a right column with the next workout (`NextWorkoutPanel`; under
  64rem a compact link in the rail). `RequireAuth` shows the same frame with a
  loader while a slow sign-in check or first pull runs (`bootScreen`), so the
  navigation is there from the first screen. Pages' sticky headers sit under
  the top bar via `--shell-top`.
  - Other workstreams' parts are mounted behind small adapters in
    `components/shell/social` (Add friends, username search, invite, and the
    Notifications bell, which renders 01's `feed/NotificationsButton` once:
    in the Feed header on phones, in the top bar from 48rem). Search is a
    stand-in until 01 publishes it. The shell renders 05's `session/WorkoutDock`
    once; while it shows it sets `--dock-h` / `data-dock` on `<html>`, the tab
    bar sits directly above it (`--tabbar-lift`), and `pb-tabbar` pages and the
    rail clear both.
- **Pilot analytics (ADR 0017):** `lib/analytics` (the offline queue and its
  rules, pure, tested) and `lib/track` (wired to `localStorage`, Supabase and
  the profile's `pilotParticipantId`). Pages call `track('<event>')`; it
  records nothing without a participant id, which the athlete gets by ticking
  the required pilot consent in onboarding (`lib/pilotConsent` gates the app
  until they have). Table: migration `0008`.
- **Muscle Profile (ADR 0020):** the Recovery tab (`pages/MuscleProfile`). Pure,
  tested estimates in `lib/muscleRegistry` (the 28 canonical muscles),
  `lib/exerciseMuscleMap` (exercise name → muscles; unmapped names are listed
  on the page), `lib/recoveryEngine`, `lib/muscleDevelopment` and `lib/muscleState`;
  coefficients in `coachingConfig`. `lib/anatomyModel` + `lib/muscleScene` build
  the procedural development figure; `components/muscles/MuscleViewer` is the
  only code that imports Three.js, and it is lazy-loaded. Preferences live in
  `profile.program.muscleProfile` (`lib/musclePrefs`). Asset plan:
  `docs/MUSCLE-PROFILE-ASSETS.md`.
- `lib/storageKeys` — every `localStorage` key. They were `coach-claude-*`
  before the rename; importing the module carries old values over once.
- `src/components/session/MovementGuide` + `src/lib/exerciseGuide` — per-exercise
  help sheets from free-exercise-db (fetched from jsDelivr, cached by the service
  worker), fuzzy-matched by name with a YouTube-search fallback. `RoutineCard`
  is the expandable warm-up/cool-down.
- `src/components/session/` — the live-workout UI (exercise tiles, set rows, rest
  timer, `ReorderList`, and `WorkoutComplete`: the full-screen finish page in
  the website's style, using its fonts from `public/fonts` (`font-mono` for
  labels, `dot-grid`; `font-pixel` only for the title, sparingly).
- **Weights-first (v1.1):** plans never schedule cardio (`promptScope` in
  `lib/promptBuilder`); Run Mode, interval rows and the run engine were removed
  (preserved on the `cardio-archive` branch). `lib/workout` and `lib/zones`
  stay so older plans and logs still load; a legacy cardio session is logged
  by hand via `QuickLogSheet`.
- **Workout clock & auto-finish (v1.1.1):** when a rest ends (or is skipped)
  the store's `setClock` records the session and the time: the next open set
  is under way (its row shows the count-up). With auto-finish on (Settings →
  Beta features, `autoSetTimer`), the first pointer-down in the Session page
  after `AUTO_FINISH_GRACE_MS` finishes that set (`lib/autoFinish`) as
  `unconfirmed` (orange tick, inputs still editable; tapping the tick
  confirms) and starts the next rest. Taps on a tick (`data-tick`) are left to
  the tick. Ticking records `workSeconds`; saving the workout confirms any
  orange sets. `setClock` is persisted.
- **Workout sheet (v1.1.4):** `/session/*` renders as a bottom sheet
  (`session/WorkoutSheet`) over the screen it was opened from: `MainApp`
  keeps rendering the last non-workout location underneath
  (`<Routes location={background}>`, Home for a deep link) and makes
  `#root` inert while the sheet is up. The sheet is portalled into the fixed
  layer, scrolls internally and has a grab handle: drag the header down,
  tap the chevron or press Escape and it slides away, then goes back
  (`history.state.idx`, else Home). The iPad rail stays beside the
  sheet (`hidesSideNav`). Before starting, **Peek** lists the planned
  exercises read-only; while in progress, **Reset session** (under "Did
  something else?") clears the log after a confirm. The **rest timer**
  (`session/RestTimer` → `RestTimerOverlay`, driven by `hooks/useRestTimer`
  and `lib/restTimer`) is silent (ADR 0022). Inside the workout it's a
  full-screen card that flicks down to collapse; collapsed, or anywhere
  else in the app, it's `session/WorkoutDock`: a bar at the bottom safe area
  (mounted once in `MainApp`) that flicks up (or taps) to open the workout.
  The tab bar stacks above it via `--dock-h`
  (`hooks/useWorkoutDock`, contract in `docs/next-update/contracts/05.md`).
  When a rest ends the workout reopens once at the exercise up next
  (`lib/workoutDock`: `restReopen` queue, cleared by skip, finish and reset).
  **Supersets** (`lib/superset`): an exercise whose coach notes say
  "Superset with the next exercise" leads into the next; the block shows
  its round and the exercise up next, A goes straight to B, and only the
  last exercise of a round rests. With auto-finish, finishing a loaded set
  focuses its weight field (`asksForWeight`). Home shows the
  workout in progress (`hooks/useCurrentWorkout`) as an "In progress" card
  at the top. Home and Progress have no entrance animations (the old
  `Reveal` was removed: it looked like loading jank). Exercise order is the
  order of `loggedExercises` (`lib/exerciseOrder`: reorder, and promote an
  exercise started early).
- **Edge swipe back:** `layout/EdgeSwipeBack` + `lib/backGesture`. A swipe
  from the left edge slides the page column away and runs the page's Back
  (registered by `PageHeader`, so only screens with a Back button have it;
  the workout sheet is pulled down instead);
  the screen underneath eases in from the left. It `preventDefault`s the
  touchstart so iOS Safari doesn't start its own history swipe, except on
  controls, so taps on the Back button still work. `data-swipe-back` tells
  `withViewTransition` to skip its transition, as the page already left.
- **Completion & sharing:** a feed post's summary can list each set
  (`formatSharedSet` in `lib/workoutFeed`; "Show weights and times",
  remembered as `shareSetDetails` in the settings store). `lib/workoutSummary` (time, volume, sets, reps, PBs
  vs. earlier sessions, per-exercise best sets) and `lib/shareCard`: three
  1080² card designs in the app's colours (summary, headline, logbook), all built
  when the page opens so iOS opens the share sheet straight from the tap.
- **Beta features** (Settings): `autoSetTimer` in the settings store turns
  auto-finish off.
- **Planning methods:** `lib/planMethods` (generate / repeat / convert /
  program, a 2 × 2 grid; the last used is remembered in the settings store
  and offered first, and an old remembered `modify` reads as `repeat`).
  "Last week" (`repeat`) copies the newest plan in the app with one tap; typing
  changes under it switches to `buildModifyPlanPrompt`.
- **AI provider (ADR 0022):** `lib/aiProvider` (the saved choice, Claude by
  default) and `lib/aiHandoff` (the one place that copies a plan prompt and
  opens Claude or ChatGPT). `components/ai/AiProviderPicker` is the control.
- **Proven programs (ADR 0017):** `lib/programLibrary` is the data: ten free,
  published programs with their source, who they suit and their workouts in
  a short notation (`'4x5,1x5+'`: the `+` marks the all-out last set;
  `'3x30s'` is a timed hold; `rpe` sets an effort target), plus custom
  splits (`custom: true`, no `source`, e.g. the Bond Split) that are listed
  but never ranked above a published program. Each workout has an `emoji`
  that starts its session title. `lib/programTemplates` scores them against the
  profile (`recommendPrograms`, weights in `PROGRAM_FIT` in
  `coachingConfig`), builds the week in the app (`buildProgramWeek`) and
  writes the "Tailor with Claude" notes (`programBrief`). Sessions it builds
  have ids `tpl-<program>-<workout>-<n>`, which is how the next week carries
  on the rotation; no extra state is saved. `components/plan/ProgramCards`
  is the filterable, sideways-scrolling row (`filterPrograms`, with the
  program being followed first); tapping a
  card opens `ProgramSheet`, which lists every workout and asks for the days
  last (prefilled by `suggestedDays`, next week if some have passed).
- `src/components/shared/` & `components/layout/` — reusable primitives
  (`Button`, `Card`, `Badge`, `PageHeader`, `ConfirmDialog`, `BottomSheet`, …). Reuse these instead of
  hand-rolling new ones. Since v1.1.2 (see `WEB-AUDIT.md`, third pass):
  - a card that opens something is `<Card to="/route">` (a native link),
    never a clickable `div`; header icon links are `HeaderIconLink`;
  - picking one or several options is `ChoiceGroup` + `ChoiceChip`
    (`shared/Choice`, native radios/checkboxes; `chipLook` for the usual
    style), not `aria-pressed` buttons; on/off is `shared/Switch`;
  - a screen sets its title with `useDocumentTitle` (`PageHeader` does it);
  - small icon buttons keep their size and add `relative hit-target`
    (index.css) for a 44px touch area;
  - text colours: `#a8a29e` secondary, `#949494` muted, `#858585` faint (the
    lowest that reads at 4.5:1 on the cards); don't go darker for text;
  - white text or icons on solid orange use `bg-accent-fill` (hover
    `bg-accent-fill-hover`), not `bg-[#d97756]`, which is too light for
    white; keep `#d97756` for orange text, icons, borders and tints;
  - decoration animates only under `prefers-reduced-motion: no-preference`
    (or `motion-safe:`), and nothing loops for more than 5 seconds.
- `src/lib/` — pure helpers: `promptBuilder` (builds the **self-contained** plan
  prompt — embeds profile + recent history as JSON), `historySummary` (bounds that
  history so the prompt isn't overloaded), `supabase` (client) + `supabaseSync`
  (push/pull rows), `weekUtils`/`dateUtils`, `cardioUtils`, `units` (kg/lb and km/mi display conversion; data stays metric), `export`, `nanoid`, `programOptions`
  (shared labels for the program preference enums).
  `useAutoSync` (in `src/hooks/`) is the push/pull facade (`RequireAuth` and
  Settings' "Sync now"); pages never call it after a change.
- **Offline sync (#27):** `lib/outbox` is the rule: a change made on this
  device and not yet pushed beats the database; everything else follows the
  database, deletions included. The store's own writes (`setProfile`, plan and
  log add/update/remove) record an outbox entry; `restoreFromRemote` and demo
  seeding record nothing. Pages only call those store actions (#37):
  `lib/pushOnChange` (started in `RequireAuth`) pushes about a second after
  each new entry, so a burst of taps goes as one push. A push sends every
  pending entry (`flushOutbox`), one flush at a time, and an entry leaves the
  outbox only once its push succeeds.
  Every pull merges through it (`mergeRemote`); the first pull after the outbox
  shipped seeds it with the local records the database doesn't have
  (`seedOutbox`). It's persisted with the store and cleared on sign-out, which
  asks first when changes are pending (Settings). While signed in,
  `lib/retryPending` (started in `RequireAuth`) pushes pending changes again
  when the device comes back online or the app returns to the foreground,
  and the sync indicator shows "N changes waiting" until they're pushed
  (`lib/syncBadge`). Check sync on an [account preview](DEPLOYMENT.md#account-previews).
- **Runners & athletes (v1.0.2):**
  - `lib/goalFlow` — what's left of the old onboarding goal tree (on the
    `cardio-archive` branch): event labels, `weeksUntil` and
    `blockLengthWeeks`. Prompt tests use athletes it built, saved in
    `lib/legacyGoalProfiles.testdata`, since older accounts still have goals
    like theirs.
  - `lib/goalPrompt` — the prompt's `<user_profile>` JSON (`profileForPrompt`) and the phase skeleton.
    `lib/goalProfile` — zones / measurement helpers and the legacy mapping.
  - `lib/workout` (reads older plans' structured workouts and converts legacy
    `intervals[]`), `lib/zones` (VDOT pace zones).
  - `lib/coachingConfig` — **every coaching number** (min weeks, ambition
    thresholds, zones, tapers, deloads). Must be reviewed by a qualified coach.
  - `lib/quickLog` — "Did something else?" and "Log a session".
- **Strength engine (ADR 0019):** `lib/strengthEngine` recommends each
  set's weight from the athlete's own logged sets (no model call);
  `lib/exerciseLoad` maps exercise names to load semantics and equipment
  grids; `lib/loadEnrichment` turns logs into observations and applies the
  result to the plan the Session page shows (never to the stored plan).
  `VITE_STRENGTH_ENGINE` = `off` | `shadow` (default: predicts and saves,
  shows Claude's weights) | `assist` | `full`.
- **Rest alerts (v1.0.6)** — a push notification when a rest ends with the app
  in the background (setup: `docs/DEPLOYMENT.md` §7):
  - `lib/restAlerts` — device support, turning alerts on (permission + push
    subscription), the test alert, and the wired-up controller.
    `lib/restAlarmController` decides when to arm and cancel (pure, tested):
    only while the app is hidden mid-rest, armed by beacon, cancelled on return.
  - `lib/restTimer` — the rest timer's rules (pure, tested): start, skip, the
    rest running out (the set clock starts from its end, once), and picking a
    rest back up on reopen with its alert (armed only where the
    notification is guaranteed silent, `lib/timerSilence`). `hooks/useRestTimer`
    wires in the clock and alert and only subscribes.
  - `public/push-sw.js` — the service worker's push and notification-click
    handlers, pulled into the generated worker by `workbox.importScripts`.
    A tapped alert opens the workout at the exercise up next: the alarm's URL
    is `/session/<id>/next/<exerciseId>` (`lib/alertLink`; a path, because
    the function only accepts word characters, `-`, `.` and `/`). With the
    app already open the worker focuses it and posts the path, which
    `ServiceWorkerLinks` in `App.tsx` navigates to in-app.
    Push only works in a build (`npm run build && npm run preview`), never
    `npm run dev`, which registers no service worker.
  - `supabase/functions/rest-alarm` — arms, cancels and (from the pg_cron
    ticker in migration `0007`) sends due alarms. `handler.ts` uses web APIs
    only so it's tested in Node; `_shared/webpush.ts` is dependency-free Web
    Push (VAPID + RFC 8291, checked against the RFC's worked example). It's
    type-checked by `tsconfig.functions.json` (part of `npm run build`);
    `deno.d.ts` stands in for the Deno globals.
  - `RestTimerOverlay` collapses to `WorkoutDock` (`workout-dock`, below the
    tab bar); the choice is remembered in the settings store. Session
    has no pinned bar: "Complete Session" sits at the end of the workout.
- `scripts/create-beta-user.mjs` — provisions beta accounts (email + password,
  pre-confirmed) with the service-role key. `scripts/check-setup.mjs` is a
  read-only status report (env vars, schema, accounts and their onboarding
  state).
- `site/` — the static marketing page published to GitHub Pages by
  `.github/workflows/pages.yml`. Plain HTML/CSS/JS, no build step, and not part
  of the app bundle.

## Conventions & gotchas

- Match the style of the file you're editing (functional components + hooks
  throughout; `import type` for type-only imports).
- **No comments in code** (ADR 0001, enforced by `npm run lint`). A
  non-obvious *why* goes in an ADR in `docs/adr/` (read the ones for the area
  you're changing first), a shortcut becomes a GitHub issue, and script usage
  goes in `scripts/README.md`. Files that still have comments are listed in
  `eslint-rules/comment-baseline.json`: they may only lose comments, and after
  deleting some run `npm run lint:comments-baseline`. `/delete-comment` runs
  the clean-up.
- [`WEB-AUDIT.md`](WEB-AUDIT.md) is the web-platform audit (accessibility,
  overlays, PWA, performance) with a prioritised backlog: check it before
  touching dialogs, sheets, forms or the bundle.
- Use `lucide-react` for icons and the existing `shared/` primitives for UI —
  don't introduce a new component library or CSS framework.
- IDs are generated with `src/lib/nanoid.ts`; dates are local-ISO via
  `weekUtils`/`dateUtils` (don't hand-roll date math — DST/Monday-start logic
  already lives there).
- Keep changes minimal and typed. Injury handling is deliberately
  proportionate (CLAUDE.md, rule 1): its wording can change, but never remove
  its safety triggers — an uncleared medical flag's limits, a niggle marked
  "worse" (lighter loading on what loads it), recent pain notes in the
  prompt's history, and changing only the exercises that provoke a niggle.
  Since check-ins were removed nothing marks a niggle "worse" any more; a
  status saved before then stays until the injury line is edited.
- `dist/` and `node_modules/` are git-ignored — never commit them.
- **No athlete data belongs in this repo.** It lives in each user's Supabase
  rows; nothing in the app writes to git any more.
