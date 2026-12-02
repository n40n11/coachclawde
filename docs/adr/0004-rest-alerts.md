# Rest alerts: a server-side alarm sent as Web Push

iOS suspends web apps in the background, so the in-app tone can't sound when
the phone is locked. Instead the app arms an alarm on the server when it goes
into the background mid-rest, and the `rest-alarm` Edge Function sends a Web
Push when the rest ends. We chose this over scheduling notifications on the
device because web apps can't schedule local notifications on iOS.

## Consequences

- **Armed only while hidden.** On screen the in-app tone does the job, so a
  notification would be a second alert: going into the background arms the
  alarm, coming back cancels it (`restAlarmController`). Rests ending within
  2 s aren't armed.
- **Arming is a beacon**, since it must survive the page being frozen. So
  everything it needs (an access token still valid when the rest ends, the
  push subscription) is prepared at rest start, and the body is `text/plain`
  JSON carrying the token itself: beacons can't set headers, and `text/plain`
  needs no CORS preflight. `verify_jwt` is off for the function; it checks
  the token against Supabase Auth itself.
- **The server clock times it.** The app sends a delay, not a time, so a phone
  whose clock is off still gets the alert on time.
- **Alarms are rows** in `public.rest_alarms` (one per athlete, service-role
  only). While any exist, a once-a-second pg_cron job calls the function with
  `tick`. Nothing waits inside the function, so the free plan's 150 s worker
  limit doesn't matter. A tick claims due rows by deleting them with
  `return=representation`, so overlapping ticks never send the same alert
  twice, and claims 1 s early so delivery lands on time.
- **Every push shows a notification**: iOS revokes push for web apps that
  receive pushes silently. A tapped alert opens the workout at the exercise up
  next via a *path* (`/session/<id>/next/<exerciseId>`), because the function
  only accepts URLs of word characters, `-`, `.` and `/`.
- **Web Push has no dependencies**: VAPID (RFC 8292) and aes128gcm (RFC 8291)
  on WebCrypto alone, so the same code runs in Deno and in the Node tests.
  `handler.ts` uses no Deno globals either; only `index.ts` (which reads the
  secrets) is Deno-specific. Keys are base64url, as browsers and the
  `web-push` tools write them. WebCrypto's ECDSA signature is already the raw
  `r||s` form JWS ES256 wants, so it needs no DER conversion.
- **Sending.** A push lives 60 s (`TTL`) at high urgency: a rest alert is
  worthless once the next set has started. The function reads every push
  service response body, so the connection can be reused and a failure
  carries its reason (Apple's `{"reason":"BadJwtToken"}`). Failures are logged
  with status and reason only, never the subscription. Subscriptions may only
  point at the known push services (FCM, Mozilla, Apple, Windows) over
  `https`, so the function can't be made to post anywhere else.
- **VAPID pitfalls.** Apple answers a mismatched key pair and a subject that
  isn't `mailto:`/`https:` alike, with 403 `BadJwtToken`, so the function
  reports either as `problem` (signing only uses the private half, so a
  mismatched pair seems to work until a push service checks it). Node refuses
  to import a private key that doesn't match the public one, rather than
  signing with it, so that import error is reported as the same mismatch.
  Secrets are trimmed when read (a VAPID subject
  with stray whitespace broke alerts in 1.0.7), except the tick secret, which
  must equal its Vault copy exactly. Legacy JWT service-role keys also go in
  `Authorization`; `sb_secret_` keys only in `apikey`. A subscription made
  with an old server key is dropped and re-made, since pushes to it would be
  rejected. Keys are generated once per deployment: rotating them breaks every
  device's subscription until alerts are turned off and on again.
- **Tones.** The in-app cues are Web Audio tones scheduled on the
  AudioContext clock, so they fire on time when JS timers are throttled. Not
  `speechSynthesis`: on iPhone it takes an exclusive audio session and stops
  the athlete's music. Where supported, `audioSession.type = 'transient'` lets
  music keep playing or duck. iPhone web apps can't vibrate; Android does.
- The rest-alert offer reads the permission once, as answering the prompt
  changes it mid-render.
