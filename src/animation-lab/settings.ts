export const PARTICLES = 65_536

export const defaults = {
  count: PARTICLES,
  speed: 1,
  size: 1.25,
  colour: '#d97756',
  bloom: 0.65,
  deformation: 0,
  scale: 1,
  limit: 0,
  paused: false,
}

export type LabSettings = typeof defaults
