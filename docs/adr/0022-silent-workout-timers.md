# Workout timers are silent

Athletes train with music on, and every timer cue (the countdown pips, the
rest-over tone, the background rest alert) either cut into it or, on iPhone,
took the audio session. The next update removes sound from the workout timer
entirely; a rest's end is shown, not heard. This replaces the "Tones" part of
ADR 0004.

## Consequences

- **No Web Audio.** `lib/audioCues` is gone and nothing creates an
  AudioContext, so the app never touches the audio session. No vibration
  either: a rest ending is shown by the timer and by reopening the workout.
- **Notifications only where they can be silent.** A web push always shows a
  notification (ADR 0004), and iPhone, iPad and Safari play the notification
  sound whatever the page asks. So rest alerts are armed only in browsers that
  honour `silent` (`timerAlertsAllowed` in `lib/timerSilence`); elsewhere the
  offer and the Settings row are hidden, and the expired rest is restored
  when the app comes back (the set clock starts from the rest's end, and the
  workout reopens at the next set if the rest ended in the last 10 minutes).
- **The push worker is shared.** `public/push-sw.js` makes only `rest-timer`
  notifications silent, so social pushes (friend requests) keep their sound.
  Their senders should set their own `tag`.
