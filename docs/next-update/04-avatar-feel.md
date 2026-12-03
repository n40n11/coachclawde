# Coach Clawde avatars and exercise ratings

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

Replace the letter-in-circle avatar with a character based on the Coach Clawde icon. Offer a headband colour picker in Settings and persist the choice. The same athlete should look consistent across search results, notifications, lists, bylines, and profiles. A neutral avatar expression is a working design choice. The exercise rating faces should have distinct expressions and readable text labels.

Let athletes rate how each exercise felt, then see that exercise’s rating in History next to its share action. Preserve existing historical ratings at their original granularity. An old session-wide rating must not silently become an individual rating for every exercise.

**Ownership and integration.** Own avatar art, renderer, headband preference and exercise-level rating storage, picker and readout. Export the avatar for account-based surfaces, the Settings section for 06, the exercise input for 05, and history readout for 03. Coordinate any shared identity read with 01. Use migration slot 0014 if persistence needs a migration and that slot is available.

**Acceptance.** Give two exercises in one session different ratings and verify the distinction after reopening. View older unrated exercises and rated sessions. Change headband colour and check the same athlete from a second account. Verify accessible names for faces and colours and operation by keyboard.
