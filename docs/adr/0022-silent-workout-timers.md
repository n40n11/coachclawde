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
- **The background rest alert stays on, with the system's own sound.** The
  silence is the app's: it makes no sound while open. A rest alert is a push
  notification (ADR 0004) shown only while the app is in the background, so it
  plays the phone's normal notification sound, and rest alerts work on every
  device that supports web push (iPhone and iPad from the Home Screen app).
  An earlier draft armed them only where `silent` was honoured and hid them on
  Apple devices; that left iPhone athletes with no alert at all. An expired
  rest is also restored when the app comes back (the set clock starts from the
  rest's end, and the workout reopens at the next set if the rest ended in the
  last 10 minutes).
