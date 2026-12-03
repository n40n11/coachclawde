import { ExerciseRatingField } from '../feel/ExerciseRatingInput'

export interface ExerciseFeelSlotProps {
  loggedSessionId: string
  plannedExerciseId: string
  exerciseName: string
}

export function ExerciseFeelSlot({ loggedSessionId, plannedExerciseId, exerciseName }: ExerciseFeelSlotProps) {
  return (
    <div className="px-4 pb-4">
      <ExerciseRatingField loggedSessionId={loggedSessionId} plannedExerciseId={plannedExerciseId} exerciseName={exerciseName} />
    </div>
  )
}
