import { useId } from 'react'
import { FEEL_LABELS, FEEL_RATINGS } from '../../lib/exerciseFeel'
import { useExerciseFeel } from '../../hooks/useExerciseFeel'
import type { Rating } from '../../types'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { chipLook } from '../shared/chipLook'
import { ClawdeFace } from '../avatar/ClawdeFace'
import { useOwnHeadband } from '../../hooks/useHeadband'

export interface ExerciseRatingInputProps {
  exerciseName: string
  value: Rating | undefined
  onChange: (feel: Rating | undefined) => void
  className?: string
}

export function ExerciseRatingInput({ exerciseName, value, onChange, className = '' }: ExerciseRatingInputProps) {
  const name = useId()
  const [headband] = useOwnHeadband()
  return (
    <div className={className}>
      <ChoiceGroup legend={`How did ${exerciseName} feel?`} className="grid grid-cols-5 gap-1.5">
        {FEEL_RATINGS.map((r) => (
          <ChoiceChip
            key={r}
            name={name}
            value={String(r)}
            checked={value === r}
            onChange={() => onChange(r)}
            className={chipLook(value === r, 'flex flex-col items-center gap-1 px-1 py-2 rounded-2xl text-xs font-medium')}
          >
            <span className="grid size-11 place-items-center overflow-hidden rounded-full bg-[#141414]">
              <ClawdeFace headband={headband} expression={r} size={44} crop="face" />
            </span>
            {FEEL_LABELS[r]}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      {value && (
        <button
          type="button"
          onClick={() => onChange(undefined)}
          className="relative hit-target mt-2 text-xs text-[#949494] underline-offset-2 hover:text-[#f5f5f0] hover:underline"
        >
          Clear rating
        </button>
      )}
    </div>
  )
}

export function ExerciseRatingField({ loggedSessionId, plannedExerciseId, exerciseName, className }: {
  loggedSessionId: string
  plannedExerciseId: string
  exerciseName: string
  className?: string
}) {
  const [feel, setFeel] = useExerciseFeel(loggedSessionId, plannedExerciseId)
  return <ExerciseRatingInput exerciseName={exerciseName} value={feel} onChange={setFeel} className={className} />
}
