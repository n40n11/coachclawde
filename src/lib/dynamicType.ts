const IOS_DEFAULT_BODY_PX = 17
const DESIGN_ROOT_PX = 16
const MIN_ROOT_PX = 14
const MAX_ROOT_PX = 24

function supportsIOSDynamicType(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    CSS.supports('font', '-apple-system-body') &&
    CSS.supports('-webkit-touch-callout', 'none')
  )
}

function applyDynamicType() {
  const probe = document.createElement('span')
  probe.style.font = '-apple-system-body'
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  document.body.appendChild(probe)
  const bodyPx = parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  if (!bodyPx) return

  const rootPx = Math.min(MAX_ROOT_PX, Math.max(MIN_ROOT_PX, (bodyPx / IOS_DEFAULT_BODY_PX) * DESIGN_ROOT_PX))
  document.documentElement.style.fontSize = `${rootPx}px`
}

export function watchDynamicType() {
  if (!supportsIOSDynamicType()) return
  applyDynamicType()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') applyDynamicType()
  })
}
