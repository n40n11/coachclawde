# Navigation, responsive layout and integration

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

Show usable navigation on the first usable screen, including slow data loads. With an active collapsed timer, position navigation directly above the dock and reserve both heights. Test scrolling, rotation, sheet transitions, and the last item on a page.

Remove the standalone Friends section from Home and Feed. Mount a compact orange Add friends pill at the top right of the social feed header, matching Workout’s Log a session pill. Replace the header Sync control with 01’s Notifications bell. Preserve underlying sync. Remove invite-code controls from the old friend-list entry point as it is retired.

On iPad and desktop, use a left mini profile with Feed, Progress, Recovery and Past Activities destinations, the selected content in the center with Feed initially selected, and the next workout with start/resume or empty state on the right. Top bar actions are username search, invite, Notifications and Settings. Reflow on iPad portrait and split view while keeping each destination reachable.

Restore the blue beta-testing banner and its WhatsApp group link, read from build-time config (ADR 0014); never commit the URL.

**Ownership and integration.** Own shared router registrations, headers, navigation, responsive CSS, Feed/Home outer layout, Settings page composition and introduction-page composition. Mount 01’s social entry points, 02’s profile routes and plan control, 03’s summary and lifting control, 04’s headband picker, 05’s dock and 07’s provider selector. Feature owners deliver components and persistence. For the You header have 02 mount the controls you supply. Inventory any remaining sync-button placements. Agree on shared store/type edits with the relevant feature owner before touching them.

**Acceptance.** Check first-render navigation with delayed data; keyboard access and active center view at desktop, iPad landscape/portrait, split view and phone sizes; layout with and without the timer; old Friends section removed; search and bell actions reachable; and the blue banner destination. After feature branches integrate, run the cross-feature journeys in the master release acceptance list.
