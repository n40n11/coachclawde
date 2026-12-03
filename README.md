<p align="center">
  <img src="site/assets/icon-512.png" width="112" alt="Coach Clawde app icon: a pixel-art crab wearing a sweatband">
</p>

<h1 align="center">Coach Clawde</h1>

<p align="center">
  <b>Plans your week. Runs your sessions. Learns from both.</b><br>
  A training app that writes next week's plan around your goal, your free days and your injuries,<br>
  then coaches you through every set and rep.
</p>

<p align="center">
  <a href="https://n40n11.github.io/coachclawde/">Website</a> ·
  <a href="https://coachclawde.almostprint.com">Open the app</a> ·
  <a href="docs/DEPLOYMENT.md">Run your own</a>
</p>

<p align="center">
  <a href="https://github.com/n40n11/coachclawde/actions/workflows/ci.yml"><img src="https://github.com/n40n11/coachclawde/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <img src="https://img.shields.io/badge/status-invite--only%20beta-d97756" alt="Status: invite-only beta">
</p>

<p align="center">
  <img src="site/assets/screens/home.webp" width="160" alt="Home: today's session and the rest of the week">
  <img src="site/assets/screens/rest.webp" width="160" alt="Rest timer between sets">
  <img src="site/assets/screens/lift.webp" width="160" alt="Logging sets in a workout">
  <img src="site/assets/screens/progress.webp" width="160" alt="Progress through a 26-week block">
</p>

> **Beta:** sign up in the app or join from a friend's invite link. Screenshots show demo data.

## What it does

- **Quick onboarding.** One short form: your goal, body, starting strength, where you train, injuries and anything else Clawde should know.
- **One-tap weekly plans.** The app builds a prompt from your goal, injuries, working weights and recent sessions and opens it in Claude or ChatGPT, your choice. Paste the JSON back and the week is set, with warm-ups and progressive overload. Or follow a proven program (GZCLP, 5/3/1 for Beginners and more) built from your own logs.
- **Guided lifting.** Log reps and weight per set, with a movement guide for every exercise. Supersets run as one block, round by round. A silent rest timer starts itself and docks at the bottom of every screen. Rate each exercise when you finish it.
- **Friends.** Share a workout to your friends' feed, tag who you trained with, and invite people with a link. Everyone gets a Coach Clawde avatar in their own headband colour.
- **Progress, recovery and past activities.** Personal bests across the block, a muscle-by-muscle recovery view, and every session in one list. Installable PWA, offline-ready, synced across devices, laid out for phones, iPads and desktop.

## How it works

No server-side AI. The app writes the prompt, you send it to Claude (or ChatGPT), and the reply comes back as typed JSON the app validates and imports.

```mermaid
flowchart LR
  A["Coach Clawde<br/>React PWA"] -- "profile, plans, sessions<br/>(row-level security)" --> S[("Supabase<br/>Postgres + Auth")]
  A -- "self-contained prompt:<br/>goal, injuries, history, rules, schema" --> C["Claude"]
  C -- "WeekPlan JSON,<br/>pasted back" --> A
```

| Piece | Where |
|---|---|
| Per-athlete prompt (only the rules and kit that apply) | `src/lib/promptBuilder.ts`, `src/lib/historySummary.ts` |
| Coaching numbers: progression, deloads, recovery | `src/lib/coachingConfig.ts` |
| Per-user data with owner-only RLS | `supabase/migrations/` |
| Rest alerts: dependency-free Web Push, timed by a pg_cron ticker | `supabase/functions/rest-alarm/`, `src/lib/restAlerts.ts` |

Without Supabase env vars the app runs in an offline single-user "local mode".

**Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, Supabase, Vitest, on Vercel. The [website](site/) is plain HTML/CSS on GitHub Pages.

## Run it locally

```bash
npm install
npm run dev
```

`npm run lint`, `npm test` and `npm run build` are the CI gates. To sign in, copy `.env.example` to `.env.local` with your Supabase keys. See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for a full deployment and [`docs/DEVELOPING.md`](docs/DEVELOPING.md) for the file map and conventions. [`CLAUDE.md`](CLAUDE.md) holds the programming rules and `WeekPlan` schema for generating plans with Claude Code.

## Credits

- Movement-guide photos and instructions: [free-exercise-db](https://github.com/yuhonas/free-exercise-db).
- Icons: [Lucide](https://lucide.dev). Fonts: Tiny5, Geist, Space Mono (SIL OFL).
- Clawde is a nod to the Claude Code mascot, now in a sweatband.

## Disclaimer

General fitness guidance, not medical advice. An independent project, not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic, PBC.

---

Built by [@n473CL0](https://github.com/n473CL0).
