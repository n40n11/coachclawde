import { flushSync } from 'react-dom'

export function withViewTransition(update: () => void | Promise<void>): void {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const swiped = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-swipe-back')
  if (typeof document === 'undefined' || !document.startViewTransition || reduce || swiped) {
    void update()
    return
  }
  const root = document.documentElement
  root.setAttribute('data-vt', '')
  const t = document.startViewTransition(async () => {
    let result: void | Promise<void> = undefined
    flushSync(() => { result = update() })
    await result
  })
  t.finished
    .catch(() => {})
    .finally(() => {
      root.removeAttribute('data-vt')
      focusNewScreen()
    })
}

export function afterPopstate(go: () => void): Promise<void> {
  return new Promise((resolve) => {
    const done = () => requestAnimationFrame(() => resolve())
    window.addEventListener('popstate', done, { once: true })
    setTimeout(resolve, 400)
    go()
  })
}

export function focusNewScreen(): boolean {
  const active = document.activeElement
  if (active && active !== document.body && active.isConnected) return true
  if (document.querySelector('[aria-modal="true"]')) return true
  const heading = document.querySelector<HTMLElement>('#root h1')
  if (!heading) return false
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
  heading.focus({ preventScroll: true })
  return true
}

export function scrollBehavior(): ScrollBehavior {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}
