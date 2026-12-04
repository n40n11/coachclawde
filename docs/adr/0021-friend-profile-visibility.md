# Friend profile visibility

A reusable invite link shares the inviter's first name before sign-in. A signed-in
athlete who accepts it becomes a direct friend. Resetting the link revokes the
old code and keeps existing friendships.

An athlete can view their own profile and their direct friends' profiles, including
friend lists, activity counts by workout date, and the date, title and duration
of every completed workout. Captions and companions come from the shared
workout post, when one exists. An athlete with a mutual friend or a pending
request can see the other person's name, friend count, mutual-friend count and
request status, and how many workouts they have finished (a count, no dates or
titles). Only athletes who share a mutual friend can start a request, or someone
who found them by username. Until they are friends, the profile shows their
activities as hidden. A profile's activity feed is that athlete's shared workout
posts; their friend list opens on its own page, with you first (marked "You"),
then friends you share, then everyone else.

A shared workout's summary lists each exercise with its finished set count and,
unless the author unticks "Show weights and times" (on the finish page, the
share sheet or Edit post; the last choice is remembered on the device), each
set's weight, reps or time (`workout_posts.show_details`, migration `0019`).

Raw workout logs, pain and injury notes, other exercise details and private
companions remain owner-only. See [ADR 0010](0010-health-data-and-safety.md). The database
returns a fixed set of fields and checks the current friendship on each read.

Avatar headband colours (`profiles.headband`, `athlete_headbands`) are readable
by every signed-in account, not just friends: avatars appear in username search
and friend requests before anyone is connected, and a colour says nothing about
training.
