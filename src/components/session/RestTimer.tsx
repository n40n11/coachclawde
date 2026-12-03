import { useEffect, useRef, useState } from 'react'
import { useRestTimer } from '../../hooks/useRestTimer'
import { useModal } from '../../hooks/useModal'
import { secondsToDisplay } from '../../lib/dateUtils'
import { Bell, CheckCircle, ChevronDown, SkipForward } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { Button } from '../shared/Button'
import { useSettingsStore } from '../../store/useSettingsStore'
import { enableRestAlerts, prepareRestAlerts, restAlertSupport } from '../../lib/restAlerts'
import { useFlick } from '../../hooks/useFlick'
import { timerAlertsAllowed } from '../../lib/timerSilence'
import { TimerRing } from './TimerRing'

export function RestTimerOverlay() {
  const { remaining, progress, isActive, label, skipTimer } = useRestTimer()
  const minimised = useSettingsStore((s) => s.restTimerMinimised)
  const setMinimised = useSettingsStore((s) => s.setRestTimerMinimised)

  if (!isActive || minimised) return null

  return (
    <RestCard
      label={label}
      time={secondsToDisplay(remaining)}
      elapsed={Math.min(1, Math.max(0, progress))}
      pulse={remaining <= 5 ? 'timer-pulse' : ''}
      onMinimise={() => setMinimised(true)}
      onSkip={skipTimer}
    />
  )
}

function RestCard({
  label, time, elapsed, pulse, onMinimise, onSkip,
}: {
  label: string
  time: string
  elapsed: number
  pulse: string
  onMinimise: () => void
  onSkip: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useModal(dialogRef, { onEscape: onMinimise, onOpenerGone: focusDock })
  const drag = useFlick({ down: onMinimise })
  const drop = Math.max(0, drag.y)
  return (
    <FixedLayer>
      <div className="absolute inset-0 z-50 flex items-end short:items-center justify-center pb-edge short:pt-safe">
        <div aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={onMinimise} />
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Rest timer"
          tabIndex={-1}
          {...drag.handlers}
          style={{ translate: drop ? `0 ${drop}px` : undefined }}
          className={`relative bg-[#111] rounded-3xl border border-[#2a2a2a] p-8 short:p-5 w-72 flex flex-col items-center gap-5 short:gap-3 slide-up outline-none touch-none select-none ${
            drag.dragging ? '' : 'motion-safe:transition-[translate] motion-safe:duration-200 motion-safe:ease-out'
          }`}
        >
          <button
            type="button"
            onClick={onMinimise}
            aria-label="Minimise rest timer"
            title="Minimise"
            className="absolute hit-target top-3 right-3 w-10 h-10 rounded-xl flex items-center justify-center text-[#949494] hover:text-[#f5f5f0] hover:bg-[#1a1a1a] transition-colors"
          >
            <ChevronDown size={20} aria-hidden />
          </button>
          <p className="text-xs text-[#949494] uppercase tracking-widest font-medium">Rest</p>
          <p className="text-sm text-[#a8a29e] text-center">{label}</p>

          <div className="relative w-32 h-32 short:w-24 short:h-24">
            <TimerRing elapsed={elapsed} className="w-full h-full" strokeWidth={8} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span role="timer" aria-label="Rest left" className={`text-4xl short:text-3xl font-bold text-[#f5f5f0] tabular-nums ${pulse}`}>{time}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="flex items-center gap-2 text-sm text-[#949494] hover:text-[#d97756] transition-colors py-2 px-4 rounded-xl hover:bg-[#d97756]/10"
          >
            <SkipForward size={16} aria-hidden />
            Skip rest
          </button>

          <RestAlertOffer />
        </div>
      </div>
    </FixedLayer>
  )
}

function focusDock() {
  requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.workout-dock button')?.focus())
}

function RestAlertOffer() {
  const restAlerts = useSettingsStore((s) => s.restAlerts)
  const dismissed = useSettingsStore((s) => s.restAlertsOfferDismissed)
  const dismiss = useSettingsStore((s) => s.dismissRestAlertsOffer)
  const [busy, setBusy] = useState(false)
  const [justEnabled, setJustEnabled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [offer] = useState(
    () => !restAlerts && !dismissed && restAlertSupport() === 'available' && timerAlertsAllowed() && Notification.permission === 'default',
  )

  useEffect(() => {
    if (offer) void prepareRestAlerts()?.catch(() => {})
  }, [offer])

  if (!offer || (dismissed && !justEnabled)) return null

  async function turnOn() {
    setBusy(true)
    setError(null)
    const result = await enableRestAlerts()
    setBusy(false)
    if (result.ok) setJustEnabled(true)
    else setError(result.message)
  }

  return (
    <div className="w-full border-t border-[#2a2a2a] pt-4 short:pt-3">
      <div role="status">
        {justEnabled && (
          <div className="flex items-start gap-2 text-xs text-[#a8a29e] leading-relaxed">
            <CheckCircle size={14} className="text-emerald-400 shrink-0 mt-0.5" aria-hidden />
            <p>Rest alerts are on. Lock your phone and you’ll still get a notification when rest is over.</p>
          </div>
        )}
      </div>
      {!justEnabled && (
        <div className="flex flex-col items-center gap-3 text-center">
          <div>
            <p className="text-xs text-[#949494] leading-relaxed">
              Get a notification when rest is over, even with your phone locked.
            </p>
            <div role="alert">
              {error && <p className="text-xs text-red-400 leading-relaxed mt-3">{error}</p>}
            </div>
          </div>
          <div className="flex gap-2 whitespace-nowrap">
            <Button size="sm" variant="secondary" onClick={turnOn} loading={busy}>
              {!busy && <Bell size={14} aria-hidden />}
              Turn on
            </Button>
            {!busy && (
              <Button size="sm" variant="ghost" onClick={dismiss}>
                Not now
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
