# Custom overlays and controls behave like native ones

Overlays live in `#fixed-layer` (ADR 0002), so `<dialog>.showModal()` can't be
used: the top layer escapes it. `useModal` gives custom overlays the native
modal behaviour instead, and shared controls are built on native inputs. The
rules below look odd in isolation; each one keeps keyboard and screen-reader
users from losing their place.

## Consequences

- **Modals** (`useModal`): focus moves in (unless a child took it with
  `autoFocus`), everything outside is `inert`, only the topmost modal answers
  Escape, and focus goes back to the opener on close, but never to a text
  field (on a phone that pops the keyboard up). Inert holds are counted per
  element, so overlapping modals can close in any order, and an element that
  was already inert is left alone. Backdrops stay live so tapping outside still
  closes. When the full-screen rest timer closes, focus goes to its opener or,
  if that's gone, to the minimised bar, which mounts in the same commit.
- **Busy and end-of-range buttons** use `aria-disabled`, not `disabled`:
  `disabled` drops keyboard focus mid-action (a busy button, a switch, a
  stepper held down to its minimum, a reorder row moved to the top).
- **Switches** are native checkboxes with the `switch` attribute (Safari draws
  its own) and `role="switch"`, styled by `.switch`, with no polyfill.
  Choice chips are native radios and checkboxes for the keyboard model.
- **Announcements.** Status and alert regions are always in the page, never
  rendered only when there's a message, so the message is announced. A rest
  running out on screen is announced too, for screen-reader users with the
  sound off (not when skipped). A hover `title` is never the only label.
  When a form is replaced, focus moves to what replaced it.
- **Taps.** A tap that starts the set timer may land on an exercise tile's
  header; the tile opens to show the orange tick, and that same click must not
  close it again.
