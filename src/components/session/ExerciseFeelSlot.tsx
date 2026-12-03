import { ExerciseRatingField } from '../feel/ExerciseRatingInput'

export interface ExerciseFeelSlotProps {
  loggedSessionId: string
  plannedExerciseId: string
  exerciseName: string
}

export function ExerciseFeelSlot(props: ExerciseFeelSlotProps) {
  return <ExerciseRatingField {...props} />
}
