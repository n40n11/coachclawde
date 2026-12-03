# Athletes choose the AI that writes their plans

Athletes can hand their plan prompt to Claude or ChatGPT. The choice is one
per account, saved as `profile.program.aiProvider` in the synced `program`
JSON, so it needs no migration; an account with nothing saved reads as
Claude. Every Copy prompt and Generate & Open entry point goes through
`lib/aiHandoff`, and a test fails if a page copies a prompt or opens an AI
itself.

## Consequences

- The prompt is the same for both: the builders say nothing provider-specific,
  so only button text and sheet copy change.
- Claude keeps ADR 0006: copy, then the `claude://` deep link, with the
  claude.ai link revealed if the page doesn't leave within 1.5 s.
- ChatGPT has no documented app scheme, so it opens `https://chatgpt.com/?q=`
  in a new tab, synchronously within the tap so it isn't popup-blocked; on
  iPhone that link opens the ChatGPT app when it's installed. `?q=` pre-fill
  isn't an official integration, so the copy starts first and the sheet
  still shows the prompt to paste.
