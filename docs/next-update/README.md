# Parallel handoffs for the next update

Give each agent one numbered brief and this index. The [release spec](../NEXT-UPDATE-SPEC.md) supplies the full product context. Start all eight workstreams together. Each owns its feature through integration and verification.

1. [Usernames, friends and notifications](01-friends.md)
2. [Profiles, friend lists and plan copying](02-profiles-plans.md)
3. [Workout sharing, lifting privacy and personal bests](03-shared-workouts.md)
4. [Coach Clawde avatars and exercise ratings](04-avatar-feel.md)
5. [Workout completion, supersets and silent timers](05-workout-timer.md)
6. [Navigation, responsive layout and integration](06-app-shell.md)
7. [AI provider preference and prompt handoff](07-ai-provider.md)
8. [Legacy pages and canonical domain](08-domain.md)

## Start from the same baseline

The workspace contains uncommitted social, workout, layout and migration work, including Feed, You and migrations 0009–0010. The handoff files are also local. Give each agent the same agreed snapshot containing that work and these briefs, using separate worktrees or branches. A fresh checkout of main alone may omit the features referenced here. Preserve existing work.

## Parallel development and integration

- Feature owners build and test their own components and data operations. Agent 06 owns shared route registration, Settings, onboarding composition and shell integration. Start with test fixtures at the interfaces below. Wire the real implementations as each becomes available and verify through the normal app entry points before declaring the feature complete.
- Use stable account IDs for profile links and social actions. Agent 01 publishes the search, request-state, notification, counts and mutual-first list interfaces first. Agent 02 supplies profile links and the profile container. Agent 03 supplies the viewer-filtered activity panel; 04 supplies the shared avatar and rating controls.
- Agent 05 supplies timer visibility and occupied dock height. Agent 06 consumes these for navigation placement. Agent 01 owns shared push-event dispatch and 05 owns rest behavior. Verify social push still arrives with timer sounds disabled.
- Shared pages get one editor at a time. Agent 06 lands shell edits to Feed before 03 wires post content. Agent 02 edits You, 03 edits History, and 05 edits the session. Agents 04 and 07 supply standalone controls. Give one owner any shared store/type change and isolate persistence by feature so concurrent edits preserve each other’s values.
- Migration reservations 0011–0014 correspond to 01–04 in order. Recheck the common baseline before assigning numbers, create only needed migrations, and land dependent migrations in order. Existing accepted friends remain accepted. Exercise server permissions with separate accounts.
- Develop independently, then integrate identity and avatar contracts, profiles and shared activity, followed by shared shell wiring. The workout, AI and domain work can advance during that sequence. Agent 06 owns final cross-feature verification against the release spec. Each feature owner fixes issues in their area.
- Follow repository review rules. Share previews and phone review steps for visual changes. Keep those PRs in draft with auto-merge off until explicit maintainer approval. Database migrations require maintainer review. Distinguish demo-preview checks from signed-in multi-account checks.

## Product assumptions carried into the briefs

Use the displayed training week for plan copying, five activities per page, lifting visibility set to Never initially, plan sharing off initially, and signed-in visitors as the enabled plan audience. Start with Claude and ChatGPT and a neutral profile expression. These are working choices from the draft. The main scope question is whether copying should adopt an entire program starting this week or next; brief 02 implements the narrower weekly copy unless the maintainer changes it.
