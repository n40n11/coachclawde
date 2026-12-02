# Email links are read before the Supabase client starts; athletes can sign up

Athletes can create their own account and reset a forgotten password from the
login screen, next to the operator-made beta accounts
(`scripts/create-beta-user.mjs`).

## Consequences

- **The link type is read from the address bar first.** Supabase's email links
  land on the app with `#access_token=…&type=recovery` (or `invite`, or
  `#error=…&error_code=otp_expired`). `lib/supabase` reads that with
  `readAuthLink` (`lib/authLink`) *before* `createClient`, because the client
  clears the hash once it has signed the athlete in, and its
  `PASSWORD_RECOVERY` event can fire before `AuthProvider` subscribes. The
  event is still listened to as a back-up.
- **Reset and invite links open "Choose a new password"** (`pages/SetPassword`,
  via `PasswordGate` in `App.tsx`) before anything else. "Not now" skips it:
  the athlete is already signed in by the link.
- **An expired or used link shows a message on the login screen**, and the
  error is taken out of the address bar.
- **Sign-up needs Supabase set up for it**: "Allow new users to sign up" on,
  working SMTP for the confirmation email, and the site in Redirect URLs
  (`DEPLOYMENT.md` §3). With "Confirm email" off, sign-up signs the athlete
  straight in (`signUpOutcome`).
- **Passwords chosen in the app are at least 8 characters**
  (`MIN_PASSWORD_LENGTH`), stricter than Supabase's default of 6.
