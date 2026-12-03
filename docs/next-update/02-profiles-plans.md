# Profiles, friend lists and plan copying

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

Make every account navigable. Between the You header and its tabs, place a tappable friend count that opens compact rows with avatar, name, and username. Another athlete’s header follows You, omits Settings, and shows the friend count plus the mutual count only when positive. Allow signed-in nonfriends to view the header and friends list. Show mutuals first, once each. Empty lists have a clear state.

On the profile, mount the visible plan card and the friends-only recent activity panel supplied by the workout-sharing agent. Provide a reusable account link for search, feed, notifications, and any other surface that names an account. Preserve scroll position on return. Plain-text companions without accounts stay plain text.

Build a rectangular card styled like the 12-week program, with plan name, available duration, current week, and session titles. Provide a Show my plan setting and enforce it on card, direct read, and copy. Working defaults are off initially and visible to signed-in profile visitors when enabled. Exclude private notes, actual lifts, and results.

The master draft interprets copying as copying the **displayed training week** into the visitor’s current or next local calendar week. Label both with dates. Preview conflicts and support cancellation. Preserve exercise order, sets, reps, supersets, and completed logs. Subsequent edits belong to the recipient. Whole-program adoption is an unresolved alternative, outside this handoff’s working scope.

**Ownership and integration.** Own You, profile and friends-list views, profile links, plan sharing and copy operations, and the plan visibility control. Give the shell agent route elements and a standalone Settings section. Consume social reads from 01, avatar from 04, and recent activity from 03. Use migration slot 0012 for plan sharing if available.

**Acceptance.** Traverse zero, singular, and multiple friend counts and a mutual-first list. Open one person from two different surfaces. As a nonfriend verify the header and permitted plan but no activity. Copy to each destination, cancel an occupied-week copy, then disable sharing and retry an old link. Verify completed activity and the author’s original plan survive.
