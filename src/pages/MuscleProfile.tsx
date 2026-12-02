import { Component, Suspense, lazy, useMemo, useState, type ReactNode } from 'react'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Card, CardSection } from '../components/shared/Card'
import { BottomSheet, SheetCloseButton } from '../components/shared/BottomSheet'
import { ChoiceChip, ChoiceGroup } from '../components/shared/Choice'
import { chipLook } from '../components/shared/chipLook'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { Button } from '../components/shared/Button'
import { MuscleDetails, MuscleLegend, MuscleList, RecoverySummaryCard } from '../components/muscles/MusclePanels'
import type { MuscleVisuals } from '../components/muscles/MuscleViewer'
import { useMuscleStates } from '../hooks/useMuscleStates'
import { useAppStore } from '../store/useAppStore'
import { withMusclePrefs } from '../lib/musclePrefs'
import { muscleColour, type DisplayMode } from '../lib/muscleColours'
import { recoverySummary } from '../lib/muscleState'
import type { MuscleId } from '../lib/muscleRegistry'
import type { AnatomyModel, MuscleProfilePrefs, RecoverySpeed } from '../types'

const MuscleViewer = lazy(() => import('../components/muscles/MuscleViewer').then((m) => ({ default: m.MuscleViewer })))

const MODES: { value: DisplayMode; label: string }[] = [
  { value: 'recovery', label: 'Recovery' },
  { value: 'development', label: 'Development' },
  { value: 'anatomy', label: 'Anatomy' },
]

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export function MuscleProfile() {
  const { muscles, unmapped, prefs, now } = useMuscleStates()
  const profile = useAppStore((s) => s.profile)
  const setProfile = useAppStore((s) => s.setProfile)
  const [mode, setMode] = useState<DisplayMode>('recovery')
  const [selected, setSelected] = useState<MuscleId | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [viewerKey, setViewerKey] = useState(0)
  const [viewerLost, setViewerLost] = useState(false)
  const [webgl] = useState(hasWebGL)

  const visuals = useMemo(() => {
    const out: MuscleVisuals = {}
    for (const m of muscles) out[m.muscleId] = { colour: muscleColour(mode, m), morph: m.morphInfluence }
    return out
  }, [muscles, mode])
  const summary = recoverySummary(muscles)
  const selectedState = muscles.find((m) => m.muscleId === selected)

  const save = (patch: MuscleProfilePrefs) => setProfile(withMusclePrefs(profile, patch))

  function select(id: MuscleId, focus = false) {
    setSelected(id)
    if (focus) requestAnimationFrame(() => document.getElementById('muscle-details')?.focus())
  }

  return (
    <div className="flex flex-col gap-5 px-4 pt-4 pb-tabbar">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#f5f5f0]">Muscle Profile</h2>
          <p className="text-xs text-[#949494]">Estimated from your logged sets. Not a measurement.</p>
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Muscle Profile settings"
          title="Muscle Profile settings"
          className="relative hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#a8a29e] hover:text-[#f5f5f0] hover:bg-[#1a1a1a]"
        >
          <SlidersHorizontal size={18} aria-hidden />
        </button>
      </div>

      <RecoverySummaryCard summary={summary} total={muscles.length} />

      <ChoiceGroup legend="Colour the model by" className="grid grid-cols-3 gap-2">
        {MODES.map((m) => (
          <ChoiceChip key={m.value} name="muscle-mode" value={m.value} checked={mode === m.value} onChange={() => setMode(m.value)} className={chipLook(mode === m.value)}>
            {m.label}
          </ChoiceChip>
        ))}
      </ChoiceGroup>

      <div className="flex flex-col gap-3">
        {!webgl || viewerLost ? (
          <ViewerFallback lost={viewerLost} onRetry={() => { setViewerLost(false); setViewerKey((k) => k + 1) }} />
        ) : (
          <ViewerBoundary key={viewerKey} fallback={<ViewerFallback lost onRetry={() => setViewerKey((k) => k + 1)} />}>
            <Suspense fallback={<div className="h-[26rem] rounded-3xl bg-[#141414] flex items-center justify-center text-sm text-[#949494]">Loading the 3D view…</div>}>
              <MuscleViewer
                variant={prefs.model}
                visuals={visuals}
                selected={selected}
                onSelect={(id) => select(id)}
                onLost={() => setViewerLost(true)}
                details={selectedState ? <MuscleDetails state={selectedState} now={now} headingId="muscle-details-full-screen" /> : null}
              />
            </Suspense>
          </ViewerBoundary>
        )}
        <p className="text-2xs text-[#858585]">
          Simplified development model ({prefs.model}): a stand-in for a licensed anatomical model, not a replica of your body.
        </p>
        <MuscleLegend mode={mode} />
      </div>

      <div role="status" aria-live="polite">
        {selectedState ? (
          <MuscleDetails state={selectedState} now={now} />
        ) : (
          <p className="text-sm text-[#949494]">Tap a muscle on the model or in the list to see its details.</p>
        )}
      </div>

      <Card>
        <CardSection>
          <h2 className="text-sm font-semibold text-[#f5f5f0] mb-3">All muscle groups</h2>
          <MuscleList muscles={muscles} selected={selected} mode={mode} onSelect={(id) => select(id, true)} />
        </CardSection>
      </Card>

      {unmapped.length > 0 && (
        <p className="text-xs text-[#858585]">
          Not counted yet (not in the exercise map): {unmapped.join(', ')}.
        </p>
      )}
      <p className="text-xs text-[#858585] leading-relaxed">
        Recovery and size are estimates from your logged sets, effort and rest time. They aren’t measured, and a high
        recovery score doesn’t mean you’re ready to train or free of injury.
      </p>

      {settingsOpen && (
        <MuscleSettings
          model={prefs.model}
          speed={prefs.recoverySpeed}
          onModel={(model) => save({ model })}
          onSpeed={(recoverySpeed) => save({ recoverySpeed })}
          onResetBaseline={() => save({ baselineFrom: new Date().toISOString() })}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  )
}

function ViewerFallback({ lost, onRetry }: { lost: boolean; onRetry: () => void }) {
  return (
    <Card>
      <CardSection className="flex flex-col items-start gap-3">
        <p className="text-sm text-[#a8a29e]">
          {lost
            ? 'The 3D view stopped. Every muscle is still listed below.'
            : 'This device can’t show the 3D view. Every muscle is listed below.'}
        </p>
        {lost && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <RotateCcw size={14} aria-hidden />
            Reload the 3D view
          </Button>
        )}
      </CardSection>
    </Card>
  )
}

class ViewerBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const SPEEDS: { value: RecoverySpeed; label: string }[] = [
  { value: 'faster', label: 'Faster' },
  { value: 'typical', label: 'Typical' },
  { value: 'slower', label: 'Slower' },
]

function MuscleSettings({ model, speed, onModel, onSpeed, onResetBaseline, onClose }: {
  model: AnatomyModel
  speed: RecoverySpeed
  onModel: (m: AnatomyModel) => void
  onSpeed: (s: RecoverySpeed) => void
  onResetBaseline: () => void
  onClose: () => void
}) {
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetDone, setResetDone] = useState(false)
  return (
    <BottomSheet label="Muscle Profile settings" onClose={onClose}>
      <div className="flex flex-col gap-5 px-5 pt-5 pb-edge">
        <div className="flex items-start justify-between">
          <h2 className="text-base font-semibold text-[#f5f5f0]">Muscle Profile settings</h2>
          <SheetCloseButton onClose={onClose} />
        </div>
        <ChoiceGroup legend="Body model" className="grid grid-cols-2 gap-2">
          {(['male', 'female'] as const).map((m) => (
            <ChoiceChip key={m} name="anatomy-model" value={m} checked={model === m} onChange={() => onModel(m)} className={chipLook(model === m)}>
              {m === 'male' ? 'Male' : 'Female'}
            </ChoiceChip>
          ))}
        </ChoiceGroup>
        <p className="-mt-3 text-xs text-[#858585]">Only changes the figure shown. Your numbers stay the same.</p>
        <ChoiceGroup legend="How quickly you usually recover" className="grid grid-cols-3 gap-2">
          {SPEEDS.map((s) => (
            <ChoiceChip key={s.value} name="recovery-speed" value={s.value} checked={speed === s.value} onChange={() => onSpeed(s.value)} className={chipLook(speed === s.value)}>
              {s.label}
            </ChoiceChip>
          ))}
        </ChoiceGroup>
        <p className="-mt-3 text-xs text-[#858585]">Slower stretches every muscle’s estimated recovery time; faster shortens it.</p>
        <div className="flex flex-col gap-2">
          <Button variant="secondary" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} aria-hidden />
            Reset development baseline
          </Button>
          <p role="status" className="text-xs text-[#858585]">
            {resetDone ? 'Baseline reset. Your next three sessions of each lift set the new one.' : 'Starts the size estimates again from your next sessions.'}
          </p>
        </div>
      </div>
      {confirmReset && (
        <ConfirmDialog
          icon={<RotateCcw size={18} aria-hidden />}
          title="Reset the development baseline?"
          confirmLabel="Reset baseline"
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            onResetBaseline()
            setConfirmReset(false)
            setResetDone(true)
          }}
        >
          Muscle sizes go back to the starting shape and grow again from the lifts you log from now on. Your logged sessions aren’t changed.
        </ConfirmDialog>
      )}
    </BottomSheet>
  )
}
