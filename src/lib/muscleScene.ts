import {
  BackSide,
  CapsuleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import type { AnatomyModel } from '../types'
import type { MuscleId } from './muscleRegistry'
import { anatomyFigure, type Ellipsoid, type Vec3 } from './anatomyModel'
import { MUSCLE_MORPH } from './coachingConfig'

export const BODY_COLOUR = '#2b2a29'
export const OUTLINE_COLOUR = '#5a554f'
export const SELECTED_OUTLINE_COLOUR = '#f5f5f0'
const MORPH_GAIN = 0.5
const OUTLINE_SCALE = 1.04
const SELECTED_OUTLINE_SCALE = 1.16

export interface MuscleScene {
  variant: AnatomyModel
  root: Group
  focusY: number
  height: number
  meshes: Map<MuscleId, Mesh[]>
  outlines: Map<Mesh, Mesh>
}

const UP = new Vector3(0, 1, 0)

function orient(mesh: Mesh, { center, axis }: Pick<Ellipsoid, 'center' | 'axis'>) {
  mesh.position.set(...center)
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, new Vector3(...axis).normalize()))
}

function muscleGeometry([across, along, depth]: Vec3): BufferGeometry {
  const geometry = new SphereGeometry(1, 28, 18)
  const pos = geometry.attributes.position
  const delta = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const belly = 1 - y * y
    const shrink = 1 - MUSCLE_MORPH.baseline * MORPH_GAIN * belly
    pos.setXYZ(i, x * across * shrink, y * along, z * depth * shrink)
    delta[i * 3] = x * across * MORPH_GAIN * belly
    delta[i * 3 + 2] = z * depth * MORPH_GAIN * belly
  }
  geometry.morphAttributes.position = [new Float32BufferAttribute(delta, 3)]
  geometry.morphTargetsRelative = true
  geometry.computeVertexNormals()
  return geometry
}

function bodyMaterial() {
  return new MeshStandardMaterial({ color: BODY_COLOUR, roughness: 0.8, metalness: 0 })
}

export function buildMuscleScene(variant: AnatomyModel): MuscleScene {
  const figure = anatomyFigure(variant)
  const root = new Group()
  root.name = `anatomy-${variant}`
  const meshes = new Map<MuscleId, Mesh[]>()
  const outlines = new Map<Mesh, Mesh>()

  for (const part of figure.body) {
    let mesh: Mesh
    if (part.shape === 'capsule') {
      const from = new Vector3(...part.from)
      const to = new Vector3(...part.to)
      mesh = new Mesh(new CapsuleGeometry(part.radius, from.distanceTo(to), 6, 16), bodyMaterial())
      orient(mesh, { center: from.clone().add(to).multiplyScalar(0.5).toArray() as Vec3, axis: to.clone().sub(from).toArray() as Vec3 })
    } else {
      const geometry = new SphereGeometry(1, 28, 18)
      geometry.scale(...part.part.radii)
      mesh = new Mesh(geometry, bodyMaterial())
      orient(mesh, part.part)
    }
    mesh.name = 'body'
    mesh.raycast = () => {}
    root.add(mesh)
  }

  for (const part of figure.muscles) {
    const geometry = muscleGeometry(part.radii)
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ roughness: 0.55, metalness: 0 }))
    mesh.name = part.id
    mesh.userData = { muscle: part.muscle, side: part.side }
    mesh.morphTargetInfluences = [MUSCLE_MORPH.baseline]
    orient(mesh, part)
    const outline = new Mesh(geometry, new MeshBasicMaterial({ color: OUTLINE_COLOUR, side: BackSide }))
    outline.name = `${part.id}-outline`
    outline.scale.setScalar(OUTLINE_SCALE)
    outline.morphTargetInfluences = mesh.morphTargetInfluences
    outline.userData = { selected: false }
    outline.raycast = () => {}
    mesh.add(outline)
    outlines.set(mesh, outline)
    root.add(mesh)
    meshes.set(part.muscle, [...(meshes.get(part.muscle) ?? []), mesh])
  }

  return { variant, root, focusY: figure.focusY, height: figure.height, meshes, outlines }
}

export function setMuscleVisual(scene: MuscleScene, muscle: MuscleId, visual: { colour: string | Color; morph: number }) {
  for (const mesh of scene.meshes.get(muscle) ?? []) {
    ;(mesh.material as MeshStandardMaterial).color.set(visual.colour)
    mesh.morphTargetInfluences![0] = Number.isFinite(visual.morph) ? Math.min(Math.max(visual.morph, 0), 1) : MUSCLE_MORPH.baseline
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
    outline.scale.setScalar(selected ? SELECTED_OUTLINE_SCALE : OUTLINE_SCALE)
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
  scene.root.clear()
  scene.meshes.clear()
  scene.outlines.clear()
}
