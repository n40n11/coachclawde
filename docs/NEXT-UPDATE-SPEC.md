# Coach Clawde next update

Draft product specification · 2 December 2026

An athlete should be able to find a friend by username, see what that friend has chosen to share, and try their training week. During a workout, logging a lift and moving to the next exercise should take as few taps as possible. These journeys should work on a phone, on an iPad, and at a desk.

## Finding friends

- **Home and Feed.** Remove the standalone Friends section. Put a compact **Add friends** pill at the top right of the social feed header, matching the **Log a session** pill in Workout but in orange. Keep the friend list on You.
- **Search and invite.** The pill opens username search. Each result shows the athlete’s icon, display name, username, and friendship action or status. Provide an **Invite a friend** button here, including when a search has no matches. It shares a join link for someone outside Coach Clawde. Remove the invite link and invite-code controls from the friend list.
- **New accounts.** Ask for a username during sign-up. Validate availability before completion, handle case-insensitive collisions, and let the athlete edit an unavailable name in place.
- **Existing accounts.** Use the part of the email before the @ as the provisional username. At the next login, offer the athlete a single opportunity in that flow to keep or change it. Persist their confirmed choice across devices. If the prefix is invalid or already taken, suggest an available variant. Preserve friendships and post links by using the account ID as the profile identity.
- **Connecting by search.** Tapping **Add friend** sends a request and changes the sender’s button to **Pending**. Only accepted connections count as friends.

## Notifications and friend requests

Replace the header Sync button with a bell labeled **Notifications**. Show a badge with the number of pending incoming requests and hide it at zero. Opening the bell lists requests newest first. Each row shows the sender’s avatar and username, links to their profile, and offers **Accept** and **Decline**. Opening the list leaves requests pending. Accepting connects both athletes. Declining dismisses the request. After either action, update the list and badge across devices. When the list is empty, show “No pending friend requests.”

Each new request also sends a device push notification when the recipient has enabled notifications. For example, “@sam sent you a friend request.” Tapping it opens that request in Notifications. A recipient with push disabled can still respond from the bell. Retrying the same request creates one inbox item and at most one push per subscribed device. If a request was already handled elsewhere, opening its notification shows the current state.

## You and other athletes’ profiles

On **You**, place a tappable **12 friends** row between the profile header and the Progress, Recovery, and Past Activities tabs. Use the actual count and singular or plural as appropriate. Tapping it opens a list of compact profile rows with Coach Clawde icons, names, and usernames. A zero count opens an empty list with an Add friends action.

Wherever an account appears in search, a friend list, a mutual list, a feed byline, or a tagged workout companion, tapping its name or icon opens the same profile. Plain-text companions without accounts have no profile destination.

Another athlete’s profile uses the You header design with the athlete’s icon, name, and username. Settings belongs only on the viewer’s own profile. Show **12 friends · 3 mutuals**, omitting the mutual count when it is zero. The friend count opens that athlete’s list, with mutual friends first and each person appearing once. A signed-in nonfriend can navigate these profiles and friend lists.

Below the header, show the plan card when sharing permits it. Accepted friends also see recent shared activities, newest first. Fetch a small page on entry and load older posts on demand. A proposed page size is five. Returning from a workout summary restores the previous position.

## Sharing workouts and plans

**Lifting privacy.** In Settings, ask “When can friends see the weights you lifted?” Apply the answer to feed cards, workout summaries, and exercise shares from history. The proposed initial setting is **Never** for accounts without a saved preference.

| Setting | What a friend sees on a shared workout |
| --- | --- |
| Always | Recorded loads for the shared exercises, with personal bests marked. |
| Personal bests only | The qualifying PB set and its load. Other sets omit their loads. |
| Never | Exercise names and permitted workout details. Omit loads, weight changes, and PB indicators that disclose lifting performance. |

**Personal bests.** Detect PBs when publishing to the feed. Reuse the workout completion rule so the finish screen and feed agree. A lift above the previous recorded best qualifies. A tie or first recorded lift does not. Compare against history preceding that workout, including when sharing an older exercise. Retrying a share must not duplicate its PB. Tapping the exercise portion of a post opens the associated workout summary. Apply the author’s current sharing rules to both surfaces, including direct links and previously published posts.

**Plan card.** Add a rectangular card modeled on the 12-week program card. Show the plan name and available context such as duration, current week, and session titles. Add a separate **Show my plan** control. Proposed audience when enabled is any signed-in profile visitor, with sharing off initially. With sharing off, omit the card and deny direct reads and copies. Plan previews and copies exclude the author’s logged weights, results, and private notes.

**Copy a week.** From the card, let the visitor preview the source training week and choose **This week** or **Next week** in their own calendar. Label both destinations with dates. Proposed source is the week currently shown on the author’s card. Copy its scheduled exercises, order, sets, reps, and superset groupings as an independent plan. Preview conflicts before changing an occupied week, preserve completed activity, and keep cancel available before saving.

## Workout logging and exercise history

- **Finish and enter weight.** When the athlete finishes the exercise or workout step that requires a weight, the finish action opens the weight field ready for input. Remove the intervening tap to start entry. Saving continues the existing completion flow. Skipping an optional weight keeps it unset.
- **Supersets.** Render alternating exercises in one block with the round number and next exercise visible. For three rounds of A and B, completing A1 advances directly to B1 with no timer. Completing B1 starts the prescribed between-round rest, then resumes at A2. Apply the same rule to groups of three or more. When rest is zero, advance immediately. After the last round, follow the next block’s prescribed transition or finish the workout.
- **Exercise feel.** Offer an exercise-level emoji scale drawn from the Coach Clawde icon. Give each face a text label and preserve existing history ratings. Use the same character in place of the initial-in-a-circle profile picture, with a neutral expression for the avatar. Let the athlete choose a headband colour in Settings and show it consistently on profiles, lists, and posts.
- **Share from history.** Place **Share** immediately to the right of each exercise’s difficulty or feel indicator. Open the feed composer with that exercise selected and its parent workout linked. Let the athlete review what friends will see before publishing.

## Timer and navigation

The navigation bar should appear and accept taps on the first usable screen, including on a cold start or slow connection. Loading a feed, profile, or workout must not delay navigation.

While a timer runs, closing the activity collapses it to a bar anchored at the bottom safe area. Stack the navigation bar directly above it. Keep both stable during scrolling, sheet transitions, tab changes, and rotation. Reserve their combined height so the last item on the page remains reachable. With the timer gone, navigation returns to its usual bottom position.

On expiry, reopen the originating activity at the next exercise or set exactly once. If it is already open, advance in place. If the app was backgrounded, restore the correct activity on return. Cancelling the timer or ending the workout clears the pending reopen.

Remove sound from the entire workout timer, including countdown cues, completion tones, and background rest alerts. Show expiry visually. Where a platform cannot guarantee a silent notification, suppress that timer notification and restore the expired state when the app resumes. Verify with music playing, with the activity collapsed, and after locking and unlocking the phone.

## iPad and desktop

Use the information layout of GitHub Home as inspiration while retaining Coach Clawde’s own components and typography.

| Region | Behavior |
| --- | --- |
| Top bar | Search for athletes by username, invite someone to join, open Notifications, or open Settings. |
| Left column | Show a mini profile and destinations for Feed, Progress, Recovery, and Past Activities. Selecting a destination changes the center content and identifies the active destination. |
| Center column | Open on the feed and use this space for the selected view. |
| Right column | Keep the next workout visible with its usual start or resume action. Show the existing empty state when none is scheduled. |

At narrower iPad widths and in split view, collapse columns before the center becomes cramped. Keep the next workout, profile, and destinations reachable. Verify phone portrait, iPad portrait and landscape, split view, and desktop with keyboard navigation.

## AI preference and launch links

- **AI provider.** Offer provider selection in the introduction and Settings. Save one preference and use it anywhere the athlete copies a plan prompt. Copy the complete prompt and use the selected provider’s name and destination in the handoff. Keep clipboard text usable when an installed app or prefilled prompt is unavailable. Proposed initial choices are Claude and ChatGPT, retaining Claude for existing users until they choose.
- **Beta testing.** Restore the blue beta-testing banner with a clearly labeled link to the beta testers’ WhatsApp group (the invite URL is build-time config and is never committed; see ADR 0014).
- **Canonical domain.** Redirect every old public production page to its equivalent on [coachclawde.almostprint.com](https://coachclawde.almostprint.com). Inventory the repository-linked GitHub Pages site, historical production aliases, and retired paths. Map old entry pages to Home when there is no equivalent. Preserve meaningful paths, query parameters, and fragments, particularly on sign-in and invite links. Verify direct visits, old bookmarks, and deep links without redirect loops. PR preview URLs must remain usable for review.

## Release acceptance

1. Sign up one athlete and migrate two existing athletes whose email prefixes match. Verify unique usernames, next-login confirmation, username search, invite sharing, and working profile links after a rename.
2. With accounts that share a mutual friend, open a profile from a feed byline, traverse its friend count, and return. Verify mutual-first ordering, the zero-mutual case, and paged activities visible only to friends.
   - Send a friend request twice and verify one pending item, one badge increment, and one push on an opted-in device. Open the push, view the sender’s profile, and accept. Verify both friend counts increase and the badge clears. With push disabled, decline another request from the bell and verify both friend counts stay the same.
3. Publish a workout containing one PB and one ordinary lift. Check all three privacy settings as a friend and as a nonfriend, including direct summary links. Change the setting after publishing and recheck.
4. Copy a visible plan to both week destinations. Exercise the occupied-week preview, cancel path, and hidden-plan case. Confirm the author’s plan and both athletes’ completed workouts retain their original data.
5. Run a superset through a no-rest handoff and a timed round break. Collapse it, switch tabs, and let the timer expire. Verify silence, bar placement, and a single return to the correct set. Finish, enter weight, rate the exercise, and share it from history.
6. On phone and iPad or desktop, verify navigation during slow loading, provider handoff after changing Settings, the beta banner destination, and redirects from the production host inventory. Share the implementation PR preview and keep the PR in draft with auto-merge off until the maintainer approves the visual changes.
