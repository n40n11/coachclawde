# Workout sharing, lifting privacy and personal bests

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

An accepted friend can open the exercise portion of a post to see its workout summary. In an athlete’s profile panel, fetch recent shared activities newest first, five per page as a working default. Load older activities on demand and restore position after opening a summary.

Provide a Settings control with Always, Personal bests only, and Never for sharing lifting weights. Proposed default is Never. Always exposes recorded loads on shared exercises. PBs only exposes qualifying sets and loads. Never omits loads, load changes, and PB indicators. Enforce current preferences and friendship on server reads, including old posts and direct summary links. Prevent stale cached details from remaining visible after permission changes.

At publication, reuse workout completion’s PB rule against records preceding the workout. A strictly heavier comparable lift qualifies. First observations and ties do not. Retrying a share cannot duplicate the PB. In History place Share immediately to the right of each exercise’s difficulty indicator. Open a preview with the exercise selected, linked to its parent workout, and with the viewer-visible details. Use account profile links for bylines and tagged accounts.

**Ownership and integration.** Own feed post rendering, composer, summary, profile activity panel, lifting privacy control, and History share placement. Consume the feel control from 04. Supply profile and shell agents with mountable panels, route element and Settings control. Agent 06 owns the Feed page header and standalone Friends section removal. Agree on separate component files for post content and shell controls before modifying Feed. Use migration slot 0013 if available.

**Acceptance.** Share a historical workout with a PB, tie and ordinary lift. Verify each privacy setting from a friend and a nonfriend account, including direct links after privacy changes. Page past five activities without duplicates. Verify a history share targets the selected exercise, retries safely, and leads to the intended summary.
