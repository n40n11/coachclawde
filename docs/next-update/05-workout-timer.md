# Workout completion, supersets and silent timers

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

From the actual **Finish workout** action, take the athlete directly to the existing weight-entry field ready for input. Trace the live flow before editing so the removed tap is the one between finishing and entering weight. Preserve optional skip, save, and existing completion data.

Group alternating exercises into one superset block with the round and next exercise visible. Completing A1 advances to B1 immediately without rest. Completing B1 starts only the prescribed between-round rest, then resumes at A2. Extend to larger groups, zero-rest rounds, and the last round’s transition. Preserve ordinary single-exercise timing.

Remove all workout timer sounds, including countdown, completion and background rest alerts. Suppress timer notifications on platforms that cannot guarantee silence. On collapse keep a persistent timer dock at the bottom safe area. On expiry return to its owning activity and next set exactly once. Resume correctly after backgrounding. Cancellation or workout completion clears any pending reopen. Fix floating or jumping in both expanded and collapsed timer presentations.

**Ownership and integration.** Own workout session/finish flow, superset transitions, rest timer, rest alarms and WorkoutDock. Supply 06 the dock, visibility and occupied-height contract for placing navigation above it. Mount 04’s exercise rating control in the session. Coordinate with 01 on shared push-worker dispatch, which 01 owns. Scope sound changes to timer events.

**Acceptance.** Record a three-round superset and one three-exercise group. Verify each no-rest handoff and timed round break. Collapse, change tabs, rotate, lock/unlock, cancel and expire while expanded and collapsed. Verify sound stays silent with music playing, the bar stays anchored, and the right activity reopens once. Count the taps from Finish workout to editable weight, save, then verify the recorded value.
