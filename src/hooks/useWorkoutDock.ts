import { useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import { useAppStore } from '../store/useAppStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { dockVisible } from '../lib/workoutDock'

export const WORKOUT_DOCK_SPACE = 'var(--workout-dock-space)'

let height = 0
const listeners = new Set<() => void>()

export function setWorkoutDockHeight(px: number) {
  if (px === height) return
  height = px
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function useWorkoutDock(): { visible: boolean; height: number } {
  const { pathname } = useLocation()
  const resting = useAppStore((s) => s.timer.isActive)
  const minimised = useSettingsStore((s) => s.restTimerMinimised)
  const visible = dockVisible({ resting, onSession: pathname.startsWith('/session/'), minimised })
  const measured = useSyncExternalStore(subscribe, () => height, () => 0)
  return { visible, height: visible ? measured : 0 }
}
