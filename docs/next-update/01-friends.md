# Usernames, friends and notifications

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

An athlete can find a username, send a request, and receive a response whether or not the recipient enables push.

- Ask for a unique, case-insensitive username at sign-up. For existing athletes, derive a provisional name from the email prefix, then let them keep or change it on next login. Handle invalid prefixes and simultaneous claims. Retain the account ID behind existing friendships and profile links.
- Provide the username search panel, including avatar, name, profile link, and relationship action. Include an Invite a friend button with a shareable join link, even for zero results. Sending a request shows Pending. Preserve existing accepted friendships.
- Deliver a Notifications bell with a pending-count badge, hidden at zero. The inbox lists newest requests first, with a linked sender, Accept, Decline, and an empty state. Reading leaves a request pending. Resolution updates both accounts and other open devices.
- Send a device notification to each opted-in recipient device for a new request. Tapping opens the corresponding request, including from a cold start. Handle already-resolved requests and retries. Inbox access works without push permission.

**Ownership and integration.** Own account provisioning, relationship storage and permissions, inbox, social push handling, search, and sign-up/login integration. Supply the shell agent with search and bell controls and a notification deep-link handler. Supply profiles and shared workouts with account-ID-based identity, accepted-friend checks, counts, and a paged friend list ordered mutuals first. Consume the avatar renderer. Use migration slot 0011 if still available at the common baseline. Keep social push distinct from rest-alert delivery.

**Acceptance.** Migrate two accounts with the same email prefix. Verify both can confirm unique usernames, old friends survive, and profile links resolve. Send the same request twice and check one pending item and one push per enabled device. Accept from push and check both counts. Decline a second request from the inbox with push off. Verify a third account cannot act on another recipient’s request.
