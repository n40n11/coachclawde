# Hand off to the installed Claude app, not a browser tab

Plans are written by Claude from a prompt the app builds. Linking to
claude.ai opens a browser tab that usually isn't signed in, so the athlete
had to log in before pasting. "Open Claude" tries the `claude://` deep link
first, which opens the installed app where they're already signed in.

## Consequences

- If nothing takes the page away within 1.5 s, the app is assumed missing and
  a claude.ai link is revealed. The browser is never opened automatically: a
  popup fired from a timer is blocked on iOS, and on desktop the browser's
  "Open Claude?" dialog keeps the page visible, so an auto-fallback would open
  a second tab. "Opened" is only a guess, so the prompt sheet stays up behind
  the hand-off. The browser link opens synchronously within the tap (after
  starting the copy) so it isn't popup-blocked.
- Both links pre-fill the chat with `?q=`, encoded with `%20` (the iOS app
  doesn't decode `+`). Links stop at 30,000 characters: claude.ai accepted
  ~39 KB in testing and a prompt with full history is ~15 KB. The prompt is
  still copied to the clipboard first, as pre-fill isn't honoured everywhere.
