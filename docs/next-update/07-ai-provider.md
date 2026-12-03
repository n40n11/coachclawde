# AI provider preference and prompt handoff

Read [coordination and integration](README.md) before implementation. Follow [the development guide](../DEVELOPING.md) for tests, PRs, preview review and migration holds.

Let athletes select an AI provider in the introduction and change it in Settings. Persist a single preference and honor it at every Copy prompt entry point. Working choices are Claude and ChatGPT, keeping Claude as the initial choice for existing users. Preserve the full plan prompt and schema, tailor any provider-specific instructions and button text, and open the selected destination. Copy remains useful when deep linking or prompt prefill is unavailable.

**Ownership and integration.** Own provider selection, preference persistence, prompt generation and copy/open behavior. Supply a reusable picker for 06 to place in introduction and Settings. Reuse the app’s existing Claude handoff behavior for Claude. Check the plan generation rules in CLAUDE.md before changing prompt text. Coordinate shared settings-store edits with 06.

**Acceptance.** Choose each provider in the introduction, copy a prompt, and verify its complete contents and destination. Switch provider in Settings, reload, and repeat from every prompt entry point. Check an existing account and the clipboard-only fallback when an external app cannot open.
