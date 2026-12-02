# Work around the installed iPhone app's WebKit quirks

Most athletes use Coach Clawde as a Home Screen app on an iPhone, where WebKit
behaves differently from Safari and from other browsers. We fix each quirk in
one place, measured on real devices, rather than designing for the lowest
common denominator. Anyone "simplifying" one of these will bring the bug back.

## Consequences

- **Fixed layer.** Screen-anchored UI (tab bar, sheets, dialogs, rest timer,
  status-bar strip) renders into `#fixed-layer` outside the app root
  (`FixedLayer`). The app root is a size container (`@container/app`), and
  WebKit can treat a size container as the containing block for
  `position: fixed` children. The layer is also named `app`, so `@3xl/app:`
  queries keep working inside it.
- **Real app height.** In standalone mode with a translucent status bar, iOS
  can report a layout viewport shorter than the screen by about the status
  bar's height. The installed app always fills the screen, so `deviceShape`
  publishes the screen size as `--app-h` (and the shortfall as
  `--viewport-gap`), and `#fixed-layer` is sized from it. Applying `--app-h`
  can change the viewport iOS reports, so it measures again two frames later.
  While the keyboard is up the last keyboard-free gap is kept so padding
  doesn't jump. Orientation is judged by width only: the keyboard shrinks the
  window's height, never its width.
- **Corner radius.** No web API exposes the display's corner radius, so it's
  looked up by screen size in points (`IPHONE_CORNER_RADIUS`) to sit the tab
  bar concentric with the bezel. Unknown sizes and Safari (where the toolbar
  sits in the corners) get the regular layout.
- **Status bar.** A strip backs the translucent status bar so content
  scrolling up on header-less screens doesn't run under the clock.
- **Keyboard.** iOS shrinks only the *visual* viewport when the keyboard
  opens, so `useKeyboardInset` publishes the gap as `--kb` (measured against
  the fixed layer) and sheets lift themselves by it. Android resizes the
  layout instead (`interactive-widget=resizes-content`), so `--kb` stays 0.
- **Dynamic Type.** WebKit exposes the iOS text-size setting only through
  `-apple-system-body`, so `dynamicType` scales the root font size from it:
  iOS/iPadOS only (detected with `-webkit-touch-callout`, since macOS Safari
  supports the keyword at 13px), normalised so the default 17px body keeps a
  16px root, capped at 150%, re-checked when the app becomes visible.
- **Edge swipe back** uses touch events, not pointer events: only
  `preventDefault` on `touchstart` stops iOS Safari's own history swipe.
- **User gestures.** iOS only opens the share sheet, starts audio, and lets
  Safari subscribe to push (with its permission prompt) inside a tap with
  nothing awaited first. So share cards are drawn when the page opens,
  `prepareRestAlerts` fetches the worker and VAPID key ahead of the tap, and
  `enableRestAlerts` is the first thing awaited in its handler.
- **Background.** iOS stops the audio clock in the background (tones are
  re-timed on return), releases the screen wake lock (re-requested on every
  `visibilitychange`; unsupported before iOS 18.4 Home Screen apps), and can
  skip `visibilitychange` when the app is swiped away (`pagehide` is watched
  too).
- **iPad detection.** iPadOS Safari reports a Mac user agent; a touch-capable
  "Mac" is an iPad.
- **Layout.** The phone ↔ iPad switch uses container queries on the `app`
  container, not media queries, so the shell responds to the space it has.
  Centred forms use `my-auto` (not `justify-center`) so a short landscape
  screen scrolls instead of pushing the form under the status bar.
- **Text entry.** Set rows keep the raw typed text, so "60." survives until
  the next digit, and Enter is ignored while an input method is composing.
