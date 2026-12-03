import { useLayoutEffect, useSyncExternalStore } from 'react'

export interface WorkoutDockState {
  visible: boolean
  height: number
}

export const HIDDEN: WorkoutDockState = { visible: false, height: 0 }
const listeners = new Set<() => void>()
let fixtureState = HIDDEN

export function publishFixture(state: WorkoutDockState) {
  fixtureState = state
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useWorkoutDock(): WorkoutDockState {
  return useSyncExternalStore(subscribe, () => fixtureState)
}

export function useDockReservation(dock: WorkoutDockState) {
  useLayoutEffect(() => {
    const root = document.documentElement
    if (!dock.visible) return
    root.style.setProperty('--dock-h', `${dock.height}px`)
    root.dataset.dock = ''
    return () => {
      root.style.removeProperty('--dock-h')
      delete root.dataset.dock
    }
  }, [dock.visible, dock.height])
}
