import { FEEL_LABELS, feelPhrase, type FeelScope } from '../../lib/exerciseFeel'
import { useOwnHeadband } from '../../hooks/useHeadband'
import type { HeadbandId } from '../../lib/avatarArt'
import type { Rating } from '../../types'
import { ClawdeFace } from '../avatar/ClawdeFace'

export interface ExerciseRatingReadoutProps {
  rating: Rating | undefined
  scope?: FeelScope
  headband?: HeadbandId
  size?: number
  className?: string
}

export function ExerciseRatingReadout({ rating, scope = 'exercise', headband, size = 24, className = '' }: ExerciseRatingReadoutProps) {
  const [own] = useOwnHeadband()
  if (!rating) return null
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-[#a8a29e] ${className}`}>
      <ClawdeFace headband={headband ?? own} expression={rating} size={size} crop="face" />
      <span aria-hidden>{FEEL_LABELS[rating]}</span>
      <span className="sr-only">{feelPhrase(rating, scope)}</span>
    </span>
  )
}
