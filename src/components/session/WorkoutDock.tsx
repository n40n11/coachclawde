import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronUp, SkipForward } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { restReopen, useRestTimer } from '../../hooks/useRestTimer'
import { setWorkoutDockHeight, useWorkoutDock } from '../../hooks/useWorkoutDock'
import { useFlick } from '../../hooks/useFlick'
import { useSettingsStore } from '../../store/useSettingsStore'
import { secondsToDisplay } from '../../lib/dateUtils'
import { rubberBand } from '../../lib/swipe'
import { reopenRoute, sessionPath } from '../../lib/workoutDock'
import { TimerRing } from './TimerRing'

function useReopenOnExpiry() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const path = useRef(pathname)
  useEffect(() => { path.current = pathname })
  useEffect(() => {
    const consume = () => {
      const expiry = restReopen.take()
      if (!expiry) return
      const route = reopenRoute(expiry, path.current, Date.now())
      if (route) navigate(route.to, { replace: route.replace })
    }
    const off = restReopen.subscribe(consume)
    consume()
    return off
  }, [navigate])
}

export function WorkoutDock() {
  const { remaining, progress, isActive, label, sessionId, nextExerciseId, skipTimer } = useRestTimer()
  const { visible } = useWorkoutDock()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const setMinimised = useSettingsStore((s) => s.setRestTimerMinimised)
  const bar = useRef<HTMLDivElement>(null)
  useReopenOnExpiry()

  useLayoutEffect(() => {
    const el = bar.current
    const root = document.documentElement
    if (!visible || !el) {
      setWorkoutDockHeight(0)
      return
    }
    const measure = () => {
      const layer = el.offsetParent as HTMLElement | null
      const space = Math.max(0, Math.round((layer?.clientHeight ?? window.innerHeight) - el.offsetTop))
      setWorkoutDockHeight(space)
      root.style.setProperty('--dock-h', `${space}px`)
      root.setAttribute('data-dock', '')
    }
    measure()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
      root.style.removeProperty('--dock-h')
      root.removeAttribute('data-dock')
      setWorkoutDockHeight(0)
    }
  }, [visible, isActive])

  const expand = () => {
    const here = sessionId && sessionPath(sessionId)
    if (!here || pathname === here || pathname.startsWith(`${here}/`)) {
      setMinimised(false)
      return
    }
    setMinimised(true)
    navigate(sessionPath(sessionId, nextExerciseId))
  }
  const drag = useFlick({ up: expand })
  const lift = rubberBand(drag.y, 40)

  if (!visible || !isActive) return null

  const time = secondsToDisplay(remaining)
  return (
    <FixedLayer>
      <div
        ref={bar}
        {...drag.handlers}
        style={{ translate: lift ? `0 ${lift}px` : undefined }}
        className={`absolute workout-dock [view-transition-name:rest-dock] z-40 touch-none select-none rounded-(--tabbar-radius) bg-[#161616] ring-1 ring-inset ring-[#2a2a2a] shadow-lg shadow-black/50 ${
          drag.dragging ? '' : 'motion-safe:transition-[translate] motion-safe:duration-200 motion-safe:ease-out'
        }`}
      >
        <div className="h-full flex items-center gap-1 p-(--tabbar-pad)">
          <button
            type="button"
            onClick={expand}
            aria-label={`Rest, ${time} left. ${label}. ${pathname.startsWith('/session/') ? 'Show the timer' : 'Open workout'}`}
            className="flex-1 min-w-0 h-full flex items-center gap-3 rounded-(--tabbar-item-radius) pl-2 pr-3 text-left hover:bg-[#1f1f1f] transition-colors"
          >
            <TimerRing elapsed={Math.min(1, Math.max(0, progress))} className="w-9 h-9 shrink-0" strokeWidth={12} />
            <span className="flex-1 min-w-0">
              <span className={`block text-lg font-bold text-[#f5f5f0] tabular-nums leading-tight ${remaining <= 5 ? 'timer-pulse' : ''}`}>{time}</span>
              <span className="block text-xs text-[#949494] truncate">{label}</span>
            </span>
            <ChevronUp size={18} className="text-[#949494] shrink-0" aria-hidden />
          </button>
          <button
            type="button"
            onClick={skipTimer}
            aria-label="Skip rest"
            title="Skip rest"
            className="h-full aspect-square shrink-0 rounded-(--tabbar-item-radius) flex items-center justify-center text-[#a8a29e] hover:text-[#d97756] hover:bg-[#d97756]/10 transition-colors"
          >
            <SkipForward size={18} aria-hidden />
          </button>
        </div>
      </div>
    </FixedLayer>
  )
}
