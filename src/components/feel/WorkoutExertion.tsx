import { useId } from 'react'
import type { Rating } from '../../types'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { chipLook } from '../shared/chipLook'
import { ClawdeFace } from '../avatar/ClawdeFace'

const levels = [
  [1, 'Easy', 5], [2, 'Light', 4], [3, 'Moderate', 3], [4, 'Hard', 2], [5, 'Max', 1],
] as const

export function WorkoutExertion({ value, onChange }: { value?: Rating; onChange: (next?: Rating) => void }) {
  const name = useId()
  return (
    <div>
      <ChoiceGroup legend="How hard was this workout?" className="grid grid-cols-5 gap-1">
        {levels.map(([rating, label, expression]) => (
          <ChoiceChip key={rating} name={name} value={String(rating)} checked={rating === value}
            onChange={() => onChange(rating)} className={chipLook(value === rating, 'flex flex-col items-center rounded-xl py-2 text-xs')}>
            <ClawdeFace headband="classic" expression={expression} size={36} />
            {label}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      {value && <button type="button" onClick={() => onChange()} className="py-2 text-xs underline">Clear rating</button>}
    </div>
  )
}
