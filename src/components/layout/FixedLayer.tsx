import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function FixedLayer({ children }: { children: ReactNode }) {
  const layer = document.getElementById('fixed-layer') ?? document.body
  return createPortal(children, layer)
}
