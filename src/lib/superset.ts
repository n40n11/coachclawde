import type { LoggedExercise, PlannedExercise } from '../types'
import { isStarted, promoteStarted } from './exerciseOrder'

const SUPERSET_NEXT = /superset with the next exercise/i

export function leadsIntoNext(planned: PlannedExercise | undefined): boolean {
  return !!planned?.coachNotes && SUPERSET_NEXT.test(planned.coachNotes)
}

export function supersetBlocks(planned: PlannedExercise[]): string[][] {
  const blocks: string[][] = []
  let current: string[] = []
  planned.forEach((ex, i) => {
    current.push(ex.id)
    if (!leadsIntoNext(ex) || i === planned.length - 1) {
      blocks.push(current)
      current = []
    }
  })
  return blocks
}

export function blockIndices(blocks: string[][], logged: LoggedExercise[], exerciseIdx: number): number[] {
  const id = logged[exerciseIdx]?.plannedExerciseId
  const ids = blocks.find((b) => b.includes(id ?? '')) ?? []
  const idx = ids.map((x) => logged.findIndex((l) => l.plannedExerciseId === x)).filter((i) => i >= 0)
  return idx.length > 1 && idx.includes(exerciseIdx) ? idx : [exerciseIdx]
}

const open = (ex: LoggedExercise | undefined, setIndex: number) => {
  const s = ex?.sets[setIndex]
  return !!s && !s.completed && !s.skipped
}

export interface SupersetPosition {
  round: number
  rounds: number
  nextIdx: number | null
}

export function supersetPosition(block: number[], logged: LoggedExercise[]): SupersetPosition {
  const rounds = Math.max(...block.map((i) => logged[i]?.sets.length ?? 0))
  for (let r = 0; r < rounds; r++) {
    for (const i of block) {
      if (open(logged[i], r)) return { round: r + 1, rounds, nextIdx: i }
    }
  }
  return { round: rounds, rounds, nextIdx: null }
}

export type SupersetTransition =
  | { kind: 'next-in-round'; nextIdx: number; round: number; rounds: number }
  | { kind: 'round-rest'; nextIdx: number; round: number; rounds: number }
  | { kind: 'block-done' }

export function supersetTransition(block: number[], logged: LoggedExercise[], exerciseIdx: number, setIndex: number): SupersetTransition {
  const rounds = Math.max(...block.map((i) => logged[i]?.sets.length ?? 0))
  const after = block.slice(block.indexOf(exerciseIdx) + 1).find((i) => open(logged[i], setIndex))
  if (after != null) return { kind: 'next-in-round', nextIdx: after, round: setIndex + 1, rounds }
  for (let r = setIndex + 1; r < rounds; r++) {
    const first = block.find((i) => open(logged[i], r))
    if (first != null) return { kind: 'round-rest', nextIdx: first, round: r + 1, rounds }
  }
  const earlier = supersetPosition(block, logged)
  if (earlier.nextIdx != null) return { kind: 'round-rest', nextIdx: earlier.nextIdx, round: earlier.round, rounds }
  return { kind: 'block-done' }
}

export function displayGroups(blocks: string[][], logged: LoggedExercise[]): number[][] {
  const blockOfId = new Map<string, number>()
  blocks.forEach((b, i) => { if (b.length > 1) b.forEach((id) => blockOfId.set(id, i)) })
  const groups: number[][] = []
  logged.forEach((ex, i) => {
    const prev = groups[groups.length - 1]
    const block = blockOfId.get(ex.plannedExerciseId)
    if (prev && block != null && blockOfId.get(logged[prev[prev.length - 1]].plannedExerciseId) === block) prev.push(i)
    else groups.push([i])
  })
  return groups
}

export function promoteWithBlock(list: LoggedExercise[], exerciseIdx: number, blocks: string[][]): LoggedExercise[] {
  const members = blockIndices(blocks, list, exerciseIdx)
  if (members.length === 1) return promoteStarted(list, exerciseIdx)
  if (members.some((i) => isStarted(list[i]))) return list
  const target = list.findIndex((e, i) => i < Math.min(...members) && !isStarted(e))
  if (target === -1) return list
  const rest = list.filter((_, i) => !members.includes(i))
  rest.splice(target, 0, ...members.map((i) => list[i]))
  return rest
}
