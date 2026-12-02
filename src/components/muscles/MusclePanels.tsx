import { formatDistanceStrict } from 'date-fns'
import { Card, CardSection } from '../shared/Card'
import { DEVELOPMENT_COLOUR_STOPS, NO_DATA_COLOUR, RECOVERY_COLOUR_STOPS } from '../../lib/coachingConfig'
import { legendGradient, recoveryColour, developmentColour, type DisplayMode } from '../../lib/muscleColours'
import { MUSCLE_REGIONS, muscleDef, type MuscleId } from '../../lib/muscleRegistry'
import { BAND_LABEL, type MuscleState, type recoverySummary } from '../../lib/muscleState'

const pct = (n: number) => `${Math.round(n)}%`
const signedPct = (ratio: number) => `${ratio >= 1 ? '+' : '−'}${Math.abs(Math.round((ratio - 1) * 100))}%`

function approxHours(hours: number): string {
  if (hours <= 0) return 'Already low'
  if (hours < 1) return 'Under an hour'
  if (hours < 36) return `About ${Math.round(hours)} h`
  return `About ${Math.round(hours / 24)} days`
}

export function RecoverySummaryCard({ summary, total }: { summary: ReturnType<typeof recoverySummary>; total: number }) {
  const { counts, mostFatigued } = summary
  const tracked = total - counts['no-data']
  const tired = counts.moderate + counts.high
  return (
    <Card>
      <CardSection className="flex flex-col gap-3">
        <p className="text-sm text-[#f5f5f0] leading-relaxed">
          {tracked === 0
            ? 'Log a weights session and each muscle you train will show its estimated recovery here.'
            : tired === 0
              ? `All ${tracked} trained muscle groups show low or mild estimated fatigue.`
              : `${tired} of ${tracked} trained muscle groups show moderate or high estimated fatigue.`}
          {mostFatigued && ` Most fatigued: ${muscleDef(mostFatigued.muscleId).name}, about ${pct(mostFatigued.recoveryPercentage!)} recovered.`}
        </p>
        <ul className="grid grid-cols-5 gap-1.5 text-center" aria-label="Muscle groups by estimated fatigue">
          {(['low', 'mild', 'moderate', 'high', 'no-data'] as const).map((band) => (
            <li key={band} className="rounded-2xl bg-[#1a1a1a] border border-[#242424] py-2 px-1">
              <span className="block text-base font-bold text-[#f5f5f0]">{counts[band]}</span>
              <span className="block text-2xs text-[#a8a29e] leading-tight">{band === 'no-data' ? 'No data' : BAND_LABEL[band].replace(' fatigue', '')}</span>
            </li>
          ))}
        </ul>
      </CardSection>
    </Card>
  )
}

export function MuscleLegend({ mode }: { mode: DisplayMode }) {
  if (mode === 'anatomy') {
    return <p className="text-xs text-[#949494]">Anatomy view: neutral colours. Tap a muscle to name it.</p>
  }
  const recovery = mode === 'recovery'
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-[#a8a29e]">
        {recovery
          ? 'Brighter orange means more estimated fatigue left from recent training.'
          : 'Brighter blue means more strength gained on this muscle’s lifts since your baseline.'}
      </p>
      <div aria-hidden className="h-2.5 rounded-full" style={{ background: legendGradient(recovery ? RECOVERY_COLOUR_STOPS : DEVELOPMENT_COLOUR_STOPS) }} />
      {recovery ? (
        <div className="flex justify-between text-2xs text-[#858585]"><span>Low fatigue</span><span>Moderate</span><span>High fatigue</span></div>
      ) : (
        <div className="relative h-4 text-2xs text-[#858585]">
          <span className="absolute left-0">−10%</span>
          <span className="absolute left-1/4 -translate-x-1/2">Baseline</span>
          <span className="absolute right-0">+30%</span>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-2xs text-[#858585]">
        <span aria-hidden className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: NO_DATA_COLOUR }} />
        Grey: not enough data yet, not “recovered”.
      </p>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 border-b border-[#222] last:border-0">
      <dt className="text-xs text-[#949494]">{label}</dt>
      <dd className="text-xs text-[#f5f5f0] text-right">{value}</dd>
    </div>
  )
}

export function MuscleDetails({ state, now, headingId = 'muscle-details' }: { state: MuscleState; now: number; headingId?: string }) {
  const m = muscleDef(state.muscleId)
  const hasData = state.status !== 'no-data'
  return (
    <Card>
      <CardSection className="flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-1 w-3 h-3 rounded-full shrink-0 ring-1 ring-[#f5f5f0]/40" style={{ background: recoveryColour(state.fatigueScore) }} />
          <div className="min-w-0">
            <h3 id={headingId} tabIndex={-1} className="text-base font-semibold text-[#f5f5f0] outline-none">{m.name}</h3>
            <p className="text-xs text-[#949494]">{m.anatomical}{m.onModel ? '' : ' · deep muscle, not shown on the model'}</p>
          </div>
          <span className="ml-auto text-xs font-semibold text-[#d97756] shrink-0">{BAND_LABEL[state.status]}</span>
        </div>
        {!hasData ? (
          <p className="text-sm text-[#a8a29e]">No logged sets train this muscle yet, so there’s nothing to estimate.</p>
        ) : (
          <dl>
            <Row label="Estimated recovery" value={pct(state.recoveryPercentage!)} />
            <Row label="Residual fatigue" value={`${state.fatigueScore!.toFixed(2)} of 1`} />
            <Row label="Until low fatigue" value={state.estimatedRecoveryHours == null ? '—' : approxHours(state.estimatedRecoveryHours)} />
            <Row label="Last trained" value={state.lastTrainedAt ? `${formatDistanceStrict(Date.parse(state.lastTrainedAt), now)} ago` : '—'} />
            <Row label="Last 7 days" value={`≈ ${state.effectiveTrainingVolume.toFixed(1)} effective sets`} />
            <Row
              label="Main exercises"
              value={state.contributingExercises.length ? state.contributingExercises.map((c) => `${c.name} (${c.sets})`).join(', ') : 'None in 3 weeks'}
            />
            <Row
              label="Strength vs baseline"
              value={state.strengthExercises.length
                ? state.strengthExercises.map((e) => `${e.name} ${signedPct(e.ratio)}${e.provisional ? '*' : ''}`).join(', ')
                : 'No baseline yet'}
            />
            <Row label="Development index" value={state.developmentIndex == null ? '—' : state.developmentIndex.toFixed(2)} />
            <Row label="Confidence" value={state.confidence[0].toUpperCase() + state.confidence.slice(1)} />
          </dl>
        )}
        {state.confidenceNotes.length > 0 && (
          <ul className="flex flex-col gap-1 text-xs text-[#a8a29e] list-disc pl-4">
            {state.confidenceNotes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
      </CardSection>
    </Card>
  )
}

export function MuscleList({ muscles, selected, mode, onSelect }: {
  muscles: MuscleState[]
  selected: MuscleId | null
  mode: DisplayMode
  onSelect: (id: MuscleId) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      {MUSCLE_REGIONS.map((region) => (
        <section key={region} aria-labelledby={`region-${region}`}>
          <h3 id={`region-${region}`} className="text-xs font-semibold uppercase tracking-wide text-[#858585] mb-1.5">{region}</h3>
          <ul className="flex flex-col gap-1">
            {muscles.filter((s) => muscleDef(s.muscleId).region === region).map((s) => {
              const def = muscleDef(s.muscleId)
              const colour = mode === 'development' ? developmentColour(s.developmentIndex) : recoveryColour(s.fatigueScore)
              return (
                <li key={s.muscleId}>
                  <button
                    type="button"
                    onClick={() => onSelect(s.muscleId)}
                    aria-current={selected === s.muscleId ? 'true' : undefined}
                    className={`w-full min-h-11 flex items-center gap-3 px-3 py-2 rounded-2xl text-left border ${
                      selected === s.muscleId ? 'border-[#d97756]/60 bg-[#d97756]/10' : 'border-transparent hover:bg-[#1a1a1a]'
                    }`}
                  >
                    <span aria-hidden className="w-3 h-3 rounded-full shrink-0 ring-1 ring-[#f5f5f0]/30" style={{ background: colour }} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm text-[#f5f5f0]">{def.name}</span>
                      {!def.onModel && <span className="block text-2xs text-[#858585]">Not shown on the model</span>}
                    </span>
                    <span className="text-xs text-[#a8a29e] text-right">
                      {mode === 'development'
                        ? s.developmentIndex == null ? 'No baseline' : `${signedPct(s.developmentIndex)} strength`
                        : s.recoveryPercentage == null ? BAND_LABEL['no-data'] : `${BAND_LABEL[s.status]} · ${pct(s.recoveryPercentage)}`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
