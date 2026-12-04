# Emails carry a code to type in, not a link to tap

Sign-in, sign-up and password-reset emails lead with an 8-digit code that the
athlete types into the login screen (`components/auth/EmailCodeForm`,
`lib/emailCode`), checked with Supabase's `verifyOtp`.

A link always opens in the phone's browser, never the Home Screen app. On an
iPhone the Home Screen app keeps its own storage, so the athlete ended up
signed in to Safari while the app stayed signed out. Work email scanners also
open links before the athlete does, which uses up a one-time link. A code
avoids both: the session starts inside the app.

## Consequences

- **The sending calls don't change.** Supabase sends a code or a link
  depending on the email template (`{{ .Token }}` or
  `{{ .ConfirmationURL }}`), not the API call. The sign-in, sign-up and
  reset templates in `docs/email/` carry only the code: a link would still
  open the browser, not the app. Links in emails sent before the change
  keep working until they expire.
- **Each flow checks its code against its own email type**: sign-in
  `email`, sign-up `signup`, reset `recovery` (`verifyType`). A reset code
  opens "Choose a new password" like a reset link (ADR 0016).
- **The code is 8 digits** (`EMAIL_CODE_LENGTH`), which must match the
  project's Email OTP length in Supabase. The field accepts pasted codes with
  spaces or dashes, offers iOS's code autofill (`one-time-code`) and checks
  itself once all 8 digits are in.
- **"Send a new code" waits 60 seconds** (`RESEND_WAIT_SECONDS`), matching
  Supabase's limit of one email per address per minute.
- **Invites stay links**: the operator sends them, and `SetPassword` already
  handles them.
