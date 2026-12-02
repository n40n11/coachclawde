import { describe, expect, it } from 'vitest'
import type { Mesh, MeshStandardMaterial } from 'three'
import { buildMuscleScene, setMuscleVisual, setSelectedMuscle, disposeMuscleScene, pickableMeshes } from './muscleScene'
import { anatomyFigure, validateMuscleMeshes } from './anatomyModel'
import { MUSCLES, MUSCLE_IDS } from './muscleRegistry'
import type { AnatomyModel } from '../types'

const variants: AnatomyModel[] = ['male', 'female']

describe('muscle scene', () => {
  it.each(variants)('gives every muscle shown on the %s model a left and right mesh', (variant) => {
    const scene = buildMuscleScene(variant)
    for (const m of MUSCLES) {
      const meshes = scene.meshes.get(m.id) ?? []
      if (m.onModel) expect(meshes.map((x) => x.name).sort()).toEqual([`${m.id}_left`, `${m.id}_right`])
      else expect(meshes).toEqual([])
    }
  })

  it('keeps both models on the same muscle identifiers', () => {
    const names = (v: AnatomyModel) => anatomyFigure(v).muscles.map((m) => m.id).sort()
    expect(names('female')).toEqual(names('male'))
    const shown = MUSCLES.filter((m) => m.onModel).map((m) => m.id)
    expect(validateMuscleMeshes(names('male'), shown)).toEqual({ missing: [], unknown: [] })
  })

  it('reports muscles a model is missing and meshes it does not recognise', () => {
    expect(validateMuscleMeshes(['biceps_left', 'cape'], ['biceps', 'triceps'])).toEqual({ missing: ['triceps'], unknown: ['cape'] })
  })

  it('gives each mesh its own material so one colour never leaks to another muscle', () => {
    const scene = buildMuscleScene('male')
    const all = [...scene.meshes.values()].flat()
    expect(new Set(all.map((m) => m.material)).size).toBe(all.length)
    setMuscleVisual(scene, 'biceps', { colour: '#ff8500', morph: 0.35 })
    const colour = (m: Mesh) => `#${(m.material as MeshStandardMaterial).color.getHexString()}`
    expect(scene.meshes.get('biceps')!.map(colour)).toEqual(['#ff8500', '#ff8500'])
    expect(scene.meshes.get('triceps')!.map(colour)).not.toContain('#ff8500')
  })

  it('changes one muscle\'s development morph without touching the others', () => {
    const scene = buildMuscleScene('female')
    setMuscleVisual(scene, 'quadriceps', { colour: '#080808', morph: 0.9 })
    expect(scene.meshes.get('quadriceps')![0].morphTargetInfluences).toEqual([0.9])
    expect(scene.meshes.get('hamstrings')![0].morphTargetInfluences).toEqual([0.35])
  })

  it('thickens the muscle belly while leaving its attachment ends in place', () => {
    const scene = buildMuscleScene('male')
    const mesh = scene.meshes.get('biceps')![0]
    const along = mesh.geometry.userData.along as Float32Array
    const delta = mesh.geometry.morphAttributes.position![0]
    let endMove = 0
    let bellyMove = 0
    for (let i = 0; i < along.length; i++) {
      const move = Math.hypot(delta.getX(i), delta.getY(i), delta.getZ(i))
      if (along[i] < 0.02 || along[i] > 0.98) endMove = Math.max(endMove, move)
      if (Math.abs(along[i] - 0.55) < 0.05) bellyMove = Math.max(bellyMove, move)
    }
    expect(endMove).toBeLessThan(0.002)
    expect(bellyMove).toBeGreaterThan(0.01)
  })

  it('builds each muscle from its anatomical heads, so the abs show eight blocks and the quads three heads', () => {
    const heads = (id: string) => anatomyFigure('male').muscles.find((m) => m.id === id)!.heads.length
    expect(heads('rectus_abdominis_left') + heads('rectus_abdominis_right')).toBe(8)
    expect(heads('quadriceps_left')).toBe(3)
    expect(heads('gastrocnemius_right')).toBe(2)
  })

  it('widens the selected muscle\'s outline and lets it shrink back when deselected', () => {
    const scene = buildMuscleScene('male')
    const outline = scene.outlines.get(scene.meshes.get('quadriceps')![0])!
    setSelectedMuscle(scene, 'quadriceps')
    expect(outline.morphTargetInfluences![1]).toBe(1)
    setSelectedMuscle(scene, 'biceps')
    expect(outline.morphTargetInfluences![1]).toBe(0)
  })

  it('outlines only the selected muscle in the highlight colour and keeps its own colour underneath', () => {
    const scene = buildMuscleScene('male')
    setMuscleVisual(scene, 'latissimus_dorsi', { colour: '#e85c00', morph: 0.35 })
    setSelectedMuscle(scene, 'latissimus_dorsi')
    const lats = scene.meshes.get('latissimus_dorsi')![0]
    expect(scene.outlines.get(lats)!.visible).toBe(true)
    expect(`#${(lats.material as MeshStandardMaterial).color.getHexString()}`).toBe('#e85c00')
    expect(scene.outlines.get(scene.meshes.get('biceps')![0])!.userData.selected).toBe(false)
    setSelectedMuscle(scene, null)
    expect(scene.outlines.get(lats)!.userData.selected).toBe(false)
  })

  it('only lets muscles be picked, not the body or outlines', () => {
    const scene = buildMuscleScene('male')
    const picks = pickableMeshes(scene)
    expect(picks.length).toBe(MUSCLES.filter((m) => m.onModel).length * 2)
    expect(picks.every((m) => m.userData.muscle)).toBe(true)
  })

  it('releases every geometry and material when disposed', () => {
    const scene = buildMuscleScene('male')
    let disposed = 0
    scene.root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      mesh.geometry.addEventListener('dispose', () => disposed++)
    })
    const geometries = new Set<unknown>()
    scene.root.traverse((o) => { if ((o as Mesh).isMesh) geometries.add((o as Mesh).geometry) })
    disposeMuscleScene(scene)
    expect(geometries.size).toBeGreaterThan(50)
    expect(disposed).toBeGreaterThanOrEqual(geometries.size)
    expect(MUSCLE_IDS.length).toBe(28)
  })
})
