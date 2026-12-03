export const modes = {
  quick: { name: 'One tap', detail: 'Log the displayed reps and go straight into rest.' },
  review: { name: 'Rest first', detail: 'Rack the weight, start rest, then enter the reps you actually did.' },
  deliberate: { name: 'My pace', detail: 'Choose exactly when each set starts, even after rest ends.' },
}

export const sets = [
  { name: 'Goblet squat', target: '8 reps · 40 lb' },
  { name: 'Goblet squat', target: '8 reps · 45 lb' },
  { name: 'Forearm plank', target: '12-second hold' },
]
export type Mode = keyof typeof modes
export type Phase = 'warmup' | 'ready' | 'lift' | 'rest' | 'hold' | 'cooldown' | 'complete'
export interface Trial { mode: Mode; phase: Phase; index: number; logs: number[]; deadline: number; taps: number; edits: number }
export type Action = { type: 'primary' | 'tick' | 'extend'; now: number } | { type: 'adjust'; reps: number; now: number }

export function begin(mode: Mode): Trial {
  return { mode, phase: 'warmup', index: 0, logs: [], deadline: 0, taps: 0, edits: 0 }
}

function enterSet(state: Trial, index: number): Trial {
  return { ...state, index, deadline: 0, phase: index === 2 || state.mode === 'deliberate' ? 'ready' : 'lift' }
}

export function advance(state: Trial, action: Action): Trial {
  const { now } = action
  const next = { ...state, taps: state.taps + Number(action.type !== 'tick') }
  const awaitingCount = state.logs.length <= state.index
  if (state.phase === 'rest') {
    if (action.type === 'extend') return { ...next, deadline: Math.max(now, state.deadline) + 15000 }
    if (action.type === 'adjust') {
      if (!Number.isInteger(action.reps) || action.reps < 0 || action.reps > 99) return state
      next.logs = [...state.logs.slice(0, state.index), action.reps]
      next.edits += Number(!awaitingCount && action.reps !== state.logs[state.index])
      return now >= state.deadline ? enterSet(next, state.index + 1) : next
    }
    if (!awaitingCount && (action.type === 'primary' || now >= state.deadline)) return enterSet(next, state.index + 1)
    return state
  }
  if (action.type === 'tick') {
    return state.phase === 'hold' && now >= state.deadline ? { ...state, phase: 'cooldown', deadline: 0 } : state
  }
  if (action.type !== 'primary') return state
  switch (state.phase) {
    case 'warmup': return enterSet(next, 0)
    case 'ready': return state.index === 2 ? { ...next, phase: 'hold', deadline: now + 12000 } : { ...next, phase: 'lift' }
    case 'lift': return { ...next, phase: 'rest', deadline: now + 15000, logs: state.mode === 'review' ? state.logs : [...state.logs, 8] }
    case 'cooldown': return { ...next, phase: 'complete' }
    default: return state
  }
}
