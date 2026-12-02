import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  type Material,
  type Texture,
} from 'three'
import type { AnatomyModel } from '../types'
import type { MuscleId } from './muscleRegistry'
import { anatomyFigure, type DetailKind, type Grid, type Vec3 } from './anatomyModel'
import { MUSCLE_MORPH } from './coachingConfig'

export const BODY_COLOUR = '#2b2a29'
export const OUTLINE_COLOUR = '#6b655d'
export const SELECTED_OUTLINE_COLOUR = '#f5f5f0'
const DETAIL_COLOURS: Record<DetailKind, string> = { muscle: '#3a3734', tendon: '#57524b' }
const FIBRE_SIZE = 64

export interface MuscleScene {
  variant: AnatomyModel
  root: Group
  focusY: number
  height: number
  meshes: Map<MuscleId, Mesh[]>
  outlines: Map<Mesh, Mesh>
  textures: Texture[]
}

function gridGeometry(grids: Grid[], useGridNormals: boolean): BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const along: number[] = []
  const morphs: number[][] = []
  const index: number[] = []
  let offset = 0
  for (const g of grids) {
    const flip = windingFlipped(g)
    for (let i = 0; i < g.pos.length; i++) {
      pos.push(...g.pos[i])
      nor.push(...g.normal[i])
      uv.push(...(g.uv?.[i] ?? [0, 0]))
      along.push(g.along?.[i] ?? 0)
    }
    g.morphs?.forEach((m, k) => {
      morphs[k] ??= []
      for (const d of m) morphs[k].push(...d)
    })
    for (let r = 0; r < g.rows - 1; r++) {
      for (let c = 0; c < g.cols - 1; c++) {
        const a = offset + r * g.cols + c
        const b = a + 1
        const d = a + g.cols
        const e = d + 1
        if (flip) index.push(a, b, d, b, e, d)
        else index.push(a, d, b, b, d, e)
      }
    }
    offset += g.pos.length
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  if (morphs.length) {
    geometry.morphAttributes.position = morphs.map((m) => new Float32BufferAttribute(m, 3))
    geometry.morphTargetsRelative = true
  }
  if (useGridNormals) geometry.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  else geometry.computeVertexNormals()
  geometry.userData.along = Float32Array.from(along)
  return geometry
}

function windingFlipped(g: Grid): boolean {
  const r = Math.floor((g.rows - 1) / 2)
  const c = Math.floor((g.cols - 1) / 2)
  const a = g.pos[r * g.cols + c]
  const b = g.pos[r * g.cols + c + 1]
  const d = g.pos[(r + 1) * g.cols + c]
  const u: Vec3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
  const v: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const h = g.normal[r * g.cols + c]
  return n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0
}

export function fibreTexture(): DataTexture {
  const data = new Uint8Array(FIBRE_SIZE * FIBRE_SIZE * 4)
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const columns = Array.from({ length: FIBRE_SIZE }, rand)
  for (let x = 0; x < FIBRE_SIZE; x++) {
    const groove = 0.5 + 0.5 * Math.cos((x / FIBRE_SIZE) * Math.PI * 2 * 8)
    for (let y = 0; y < FIBRE_SIZE; y++) {
      const v = Math.round(255 * (0.55 * groove + 0.3 * columns[x] + 0.15 * rand()))
      data.set([v, v, v, 255], (y * FIBRE_SIZE + x) * 4)
    }
  }
  const texture = new DataTexture(data, FIBRE_SIZE, FIBRE_SIZE)
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function solid(colour: string, roughness: number) {
  return new MeshStandardMaterial({ color: colour, roughness, metalness: 0 })
}

export function buildMuscleScene(variant: AnatomyModel): MuscleScene {
  const figure = anatomyFigure(variant)
  const root = new Group()
  root.name = `anatomy-${variant}`
  const meshes = new Map<MuscleId, Mesh[]>()
  const outlines = new Map<Mesh, Mesh>()
  const fibres = fibreTexture()

  const body = new Mesh(gridGeometry(figure.body, true), solid(BODY_COLOUR, 0.85))
  body.name = 'body'
  body.raycast = () => {}
  root.add(body)

  for (const detail of figure.details) {
    const mesh = new Mesh(gridGeometry(detail.grids, false), solid(DETAIL_COLOURS[detail.kind], detail.kind === 'tendon' ? 0.45 : 0.7))
    if (detail.kind === 'muscle') Object.assign(mesh.material, { bumpMap: fibres, bumpScale: 0.6 })
    mesh.name = `detail-${detail.kind}`
    mesh.raycast = () => {}
    root.add(mesh)
  }

  for (const part of figure.muscles) {
    const mesh = new Mesh(gridGeometry(part.heads, false), new MeshStandardMaterial({ roughness: 0.5, metalness: 0, bumpMap: fibres, bumpScale: 0.8 }))
    mesh.name = part.id
    mesh.userData = { muscle: part.muscle, side: part.side }
    mesh.morphTargetInfluences = [MUSCLE_MORPH.baseline]
    const outline = new Mesh(gridGeometry(part.outline, false), new MeshBasicMaterial({ color: OUTLINE_COLOUR }))
    outline.name = `${part.id}-outline`
    outline.morphTargetInfluences = [MUSCLE_MORPH.baseline, 0]
    outline.userData = { selected: false }
    outline.raycast = () => {}
    mesh.add(outline)
    outlines.set(mesh, outline)
    root.add(mesh)
    meshes.set(part.muscle, [...(meshes.get(part.muscle) ?? []), mesh])
  }

  return { variant, root, focusY: figure.focusY, height: figure.height, meshes, outlines, textures: [fibres] }
}

export function setMuscleVisual(scene: MuscleScene, muscle: MuscleId, visual: { colour: string | Color; morph: number }) {
  const morph = Number.isFinite(visual.morph) ? Math.min(Math.max(visual.morph, 0), 1) : MUSCLE_MORPH.baseline
  for (const mesh of scene.meshes.get(muscle) ?? []) {
    ;(mesh.material as MeshStandardMaterial).color.set(visual.colour)
    mesh.morphTargetInfluences![0] = morph
    scene.outlines.get(mesh)!.morphTargetInfluences![0] = morph
  }
}

export function muscleColourOf(scene: MuscleScene, muscle: MuscleId): Color | undefined {
  const mesh = scene.meshes.get(muscle)?.[0]
  return mesh ? (mesh.material as MeshStandardMaterial).color : undefined
}

export function setSelectedMuscle(scene: MuscleScene, muscle: MuscleId | null) {
  for (const [mesh, outline] of scene.outlines) {
    const selected = mesh.userData.muscle === muscle
    outline.userData.selected = selected
    ;(outline.material as MeshBasicMaterial).color.set(selected ? SELECTED_OUTLINE_COLOUR : OUTLINE_COLOUR)
    outline.morphTargetInfluences![1] = selected ? 1 : 0
  }
}

export function pickableMeshes(scene: MuscleScene): Mesh[] {
  return [...scene.meshes.values()].flat()
}

export function disposeMuscleScene(scene: MuscleScene) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  scene.root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    geometries.add(mesh.geometry)
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(m)
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) m.dispose()
  for (const t of scene.textures) t.dispose()
  scene.root.clear()
  scene.meshes.clear()
  scene.outlines.clear()
}
