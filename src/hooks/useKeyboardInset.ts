import { useEffect } from 'react'
import { scrollBehavior } from '../lib/viewTransition'

export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    let frame = 0
    let wasOpen = false

    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const zoomed = vv.scale > 1.01
        const base = document.getElementById('fixed-layer')?.clientHeight || window.innerHeight
        const gap = Math.round(base - vv.height - vv.offsetTop)
        const open = !zoomed && gap > 80
        root.style.setProperty('--kb', open ? `${gap}px` : '0px')
        root.toggleAttribute('data-keyboard', open)

        if (open && !wasOpen) {
          const el = document.activeElement
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
            el.scrollIntoView({ block: 'center', behavior: scrollBehavior() })
          }
        }
        wasOpen = open
      })
    }

    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--kb')
      root.removeAttribute('data-keyboard')
    }
  }, [])
}
