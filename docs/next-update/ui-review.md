# Megaupdate UI review

The review build is [draft PR #104](https://github.com/n40n11/coachclawde/pull/104). It includes the overlapping work from #103 (inbox), #105 (avatars), #106 (workout), and #107 (AI choice). Review the combined preview. The individual branch previews can still show earlier designs.

| Task | Amendment on #104 | How to review |
| --- | --- | --- |
| Use miniature Clawdes for exertion | Implemented | Complete a workout. Each option shows the whole mascot with a different expression. |
| Rate the whole workout | Browser verified | Choose Hard at completion, save, then check Past Activities for Effort 4/5. |
| Give supersets one normal exercise block with named subblocks and alternating sets | Browser verified | A two-set A and one-set B display as A1, B1, A2. The rep controls still complete the correct set. |
| Remove circular profile frames | Implemented | Inspect the feed byline and wide profile rail. |
| Defer headband colours and unlocks | Implemented | The classic app mark is fixed. Settings has no colour picker. |
| Span the whole wide screen with one app bar | Browser verified | At desktop width, the app bar starts above the left rail and extends to the right edge. |
| Remove duplicate wide tabs and page bar | Implemented | Compare Home and You at phone and desktop widths. Desktop uses the rail for section navigation. |
| Put Next workout beside Feed | Implemented | Open Home on desktop. The feed and next-workout panel share a bounded content area. |
| Use the supplied wide-layout reference | Ready for visual approval | Compare the full-width bar, left rail, feed column and adjacent workout panel to the reference. |
| Move Plan week and Log activity up on wide screens | Browser checked | Open Log activity from the app bar. The duplicate Workout controls are hidden at this width. |
| Use rows for wide Past Activities | Implemented | Select Past Activities on desktop. Sessions align in rows with the date and details alongside the title. Phone retains cards. |
| Give notifications a flat page | Browser verified in demo | From Home, open the bell. The inbox has its own URL, empty state and Back control. Signed-in request actions need account verification. |
| Give friend search a separate page | Browser verified in demo | Open Add friends. The page searches existing friends and offers an invite. Discovery of new athletes by username depends on the account-directory work. |
| Keep the bell on Home | Browser verified | Open Home, then You or Find friends. Only Home has the bell. |
| Make the wide profile static and show the friend count | Implemented, demo checked | Inspect the rail. The demo shows 0 friends. A signed-in count reads the athlete profile and refreshes after an inbox response. |
| Explain AI formatting of personal plans in onboarding | Implemented | At the AI choice, read the note about importing a plan you already have. |
| Keep the minimised rest timer still on return | Browser verified | Minimise during a rest, leave the workout, and return. The dock stays in the same position and the expanded timer stays closed. |

Automated verification on the review build includes lint, the production bundle, 570 unit tests, the phone completion flow, a 1536 px desktop layout check and a browser exercise with an uneven superset and active timer. Visual approval and signed-in verification remain open. No release is part of this review.
