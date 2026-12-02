import { useEffect, useRef, useState, type RefObject } from 'react'

export function useModal(
  panel: RefObject<HTMLElement | null>,
  { onEscape, onOpenerGone }: { onEscape?: () => void; onOpenerGone?: () => void } = {},
) {
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null,
  )
  const handlers = useRef({ onEscape, onOpenerGone })
  useEffect(() => {
    handlers.current = { onEscape, onOpenerGone }
  })

  useEffect(() => {
    const el = panel.current
    if (!el) return
    const entry = { onEscape: () => handlers.current.onEscape?.() }
    openModals.push(entry)
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })
    const release = inertOutside(el)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || openModals.at(-1) !== entry) return
      e.preventDefault()
      entry.onEscape()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      openModals.splice(openModals.indexOf(entry), 1)
      release()
      if (!opener?.isConnected) {
        handlers.current.onOpenerGone?.()
        return
      }
      if (!isTextField(opener)) opener.focus({ preventScroll: true })
    }
  }, [panel, opener])
}

const openModals: { onEscape: () => void }[] = []

function isTextField(el: Element) {
  return el.matches('input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit]), textarea, select, [contenteditable]')
}

const holds = new WeakMap<HTMLElement, number>()

function inertOutside(keep: HTMLElement): () => void {
  const held: HTMLElement[] = []
  for (let node: HTMLElement | null = keep; node && node !== document.body; node = node.parentElement) {
    const parent: HTMLElement | null = node.parentElement
    if (!parent) break
    for (const sibling of Array.from(parent.children)) {
      if (sibling === node || !(sibling instanceof HTMLElement)) continue
      if (sibling.getAttribute('aria-hidden') === 'true' || sibling.tagName === 'SCRIPT') continue
      const n = holds.get(sibling)
      if (n === undefined) {
        if (sibling.inert) continue
        sibling.inert = true
      }
      holds.set(sibling, (n ?? 0) + 1)
      held.push(sibling)
    }
  }
  return () => {
    for (const el of held) {
      const n = holds.get(el) ?? 1
      if (n > 1) {
        holds.set(el, n - 1)
      } else {
        holds.delete(el)
        el.inert = false
      }
    }
  }
}
