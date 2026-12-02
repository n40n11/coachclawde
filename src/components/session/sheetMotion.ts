import { createContext } from 'react'

export interface SheetMotion {
  progress: number
  dragging: boolean
  follow: (progress: number | null) => void
  dismiss: () => void
}

export const SheetContext = createContext<SheetMotion | null>(null)
