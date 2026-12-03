export const events = {
  start: { label: 'Session start', simulation: 'vortex-rings' },
  active: { label: 'Active set', simulation: 'torus-knot' },
  setComplete: { label: 'Set completion', simulation: 'fireworks' },
  rest: { label: 'Rest countdown', simulation: 'chladni' },
  expiry: { label: 'Rest expiry', simulation: 'pulsar' },
  complete: { label: 'Workout completion', simulation: 'galaxy-spiral' },
} as const

export type LabEvent = keyof typeof events
export const REST_SECONDS = 15

export function getRestFrame(deadline: number, now: number) {
  const left = deadline - now
  return { seconds: Math.max(0, Math.ceil(left / 1000)), expired: left <= 0 }
}
