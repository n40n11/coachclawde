import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { DockState } from '../../hooks/useWorkoutDock'
import { useFlick } from '../../hooks/useFlick'
import { useSettingsStore } from '../../store/useSettingsStore'
import { rubberBand } from '../../lib/swipe'
import { withViewTransition } from '../../lib/viewTransition'
import { SessionIcon } from '../shared/SessionIcon'

const MODE_COLOUR = { rest: '#d97756', set: '#f59e0b', workout: '#d97756' } as const

const STRETCH = 120
const LIFT = 48

export function WorkoutDockButton({ dock }: { dock: DockState }) {
  const navigate = useNavigate()
  const setMinimised = useSettingsStore((s) => s.setRestTimerMinimised)
  const open = () => withViewTransition(() => navigate(`/session/${dock.sessionId}`))
  const openHere = () => {
    if (dock.mode === 'rest') setMinimised(false)
    const at = dock.exerciseId ? `/next/${encodeURIComponent(dock.exerciseId)}` : ''
    withViewTransition(() => navigate(`/session/${dock.sessionId}${at}`))
  }
  const { x, y, dragging, handlers } = useFlick({ right: open, up: openHere })
  const stretch = rubberBand(x, STRETCH)
  const lift = rubberBand(y, LIFT)
  const r = 44
  const c = 2 * Math.PI * r
  const colour = MODE_COLOUR[dock.mode]
  return (
    <button
      {...handlers}
      onClick={open}
      aria-label={`${dock.label}. Open your workout`}
      title="Open your workout (drag right, or flick up for the exercise you’re on)"
      style={{ width: `calc(var(--tabbar-h) + ${stretch}px)`, translate: lift ? `0 ${lift}px` : undefined }}
      className={`vt-workout-timer relative h-full shrink-0 rounded-full bg-[#161616]/90 backdrop-blur-xl ring-1 ring-inset ring-[#2a2a2a] shadow-lg shadow-black/50 flex items-center justify-start overflow-hidden touch-none select-none ${
        dragging ? '' : 'transition-[width,translate,scale] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-95'
      }`}
    >
      <span className="relative h-full aspect-square shrink-0 flex items-center justify-center">
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r={r} fill="none" stroke="#242424" strokeWidth="6" />
          <circle
            cx="50" cy="50" r={r} fill="none" stroke={colour} strokeWidth="6" strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - dock.fill)}
            className="transition-[stroke-dashoffset] duration-500 ease-linear"
          />
        </svg>
        {dock.mode === 'rest' ? (
          <span className={`relative text-xs font-bold tabular-nums text-[#f5f5f0] ${dock.fill < 0.1 ? 'timer-pulse' : ''}`}>
            {dock.time}
          </span>
        ) : (
          <SessionIcon type={dock.type} size={20} className="relative text-[#f5f5f0]" />
        )}
      </span>
      <span
        aria-hidden
        style={{ opacity: Math.min(1, stretch / 70) }}
        className="flex items-center gap-1 pr-4 text-sm font-semibold text-[#f5f5f0] whitespace-nowrap"
      >
        Workout <ChevronRight size={16} className="text-[#d97756]" />
      </span>
    </button>
  )
}
