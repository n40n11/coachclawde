import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Mesh,
  type MeshStandardMaterial,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { ChevronDown, ChevronUp, Maximize2, Minimize2, RotateCcw } from 'lucide-react'
import type { AnatomyModel } from '../../types'
import { muscleDef, type MuscleId } from '../../lib/muscleRegistry'
import {
  buildMuscleScene,
  disposeMuscleScene,
  pickableMeshes,
  setMuscleVisual,
  setSelectedMuscle,
  type MuscleScene,
} from '../../lib/muscleScene'

export type MuscleVisuals = Partial<Record<MuscleId, { colour: string; morph: number }>>

type View = 'front' | 'back' | 'reset'

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const MIN_POLAR = Math.PI * 0.28
const MAX_POLAR = Math.PI * 0.68
const START_DISTANCE = 3.3
const TAP_SLOP_PX = 6
const COLOUR_MS = 400
const VIEW_MS = 350

interface Stage {
  renderer: WebGLRenderer
  camera: PerspectiveCamera
  controls: OrbitControls
  scene: Scene
  model: MuscleScene | null
  render: () => void
  animate: (step: (t: number) => void, ms: number) => void
}

export function MuscleViewer({
  variant, visuals, selected, onSelect, onLost, details,
}: {
  variant: AnatomyModel
  visuals: MuscleVisuals
  selected: MuscleId | null
  onSelect: (id: MuscleId) => void
  onLost: () => void
  details?: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const latest = useRef({ visuals, selected, onSelect, onLost })
  const [ready, setReady] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(true)

  useEffect(() => {
    latest.current = { visuals, selected, onSelect, onLost }
  })

  useEffect(() => {
    const el = host.current!
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.domElement.className = 'block w-full h-full'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    el.appendChild(renderer.domElement)

    const scene = new Scene()
    scene.add(new HemisphereLight('#ffffff', '#3a2a20', 1.6))
    scene.add(new AmbientLight('#ffffff', 0.35))
    const key = new DirectionalLight('#ffffff', 2.2)
    key.position.set(1.5, 2.5, 2.5)
    const rim = new DirectionalLight('#ffd9c2', 1.4)
    rim.position.set(-1.5, 1.8, -2.5)
    scene.add(key, rim)

    const camera = new PerspectiveCamera(32, 1, 0.05, 20)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enablePan = false
    controls.enableDamping = false
    controls.minPolarAngle = MIN_POLAR
    controls.maxPolarAngle = MAX_POLAR
    controls.minDistance = 1.1
    controls.maxDistance = 5
    controls.rotateSpeed = 0.8
    renderer.domElement.style.touchAction = 'pan-y'

    let frame = 0
    const render = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        renderer.render(scene, camera)
      })
    }
    let anim = 0
    const animate = (step: (t: number) => void, ms: number) => {
      cancelAnimationFrame(anim)
      if (ms <= 0 || reduceMotion()) {
        step(1)
        render()
        return
      }
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / ms)
        step(1 - (1 - t) ** 3)
        renderer.render(scene, camera)
        if (t < 1) anim = requestAnimationFrame(tick)
      }
      anim = requestAnimationFrame(tick)
    }
    controls.addEventListener('change', render)

    const resize = () => {
      const { width, height } = el.getBoundingClientRect()
      if (!width || !height) return
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      render()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)

    const raycaster = new Raycaster()
    let down: { x: number; y: number } | null = null
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
    const onUp = (e: PointerEvent) => {
      const s = stage.current
      if (!down || !s?.model) return
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
      down = null
      if (moved > TAP_SLOP_PX) return
      const rect = renderer.domElement.getBoundingClientRect()
      const point = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(point, camera)
      const hit = raycaster.intersectObjects(pickableMeshes(s.model), false)[0]
      const muscle = hit?.object.userData.muscle as MuscleId | undefined
      if (muscle) latest.current.onSelect(muscle)
    }
    const onLost = (e: Event) => {
      e.preventDefault()
      latest.current.onLost()
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)
    renderer.domElement.addEventListener('webglcontextlost', onLost)

    stage.current = { renderer, camera, controls, scene, model: null, render, animate }
    resize()

    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(anim)
      observer.disconnect()
      controls.dispose()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      renderer.domElement.removeEventListener('webglcontextlost', onLost)
      if (stage.current?.model) disposeMuscleScene(stage.current.model)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      stage.current = null
    }
  }, [])

  useEffect(() => {
    const s = stage.current
    if (!s) return
    if (s.model) {
      s.scene.remove(s.model.root)
      disposeMuscleScene(s.model)
    }
    const model = buildMuscleScene(variant)
    for (const [id, v] of Object.entries(latest.current.visuals) as [MuscleId, { colour: string; morph: number }][]) setMuscleVisual(model, id, v)
    setSelectedMuscle(model, latest.current.selected)
    s.model = model
    s.scene.add(model.root)
    placeCamera(s, 'reset', false)
    setReady(true)
    s.render()
  }, [variant])

  useEffect(() => {
    const s = stage.current
    const model = s?.model
    if (!s || !model) return
    const from = new Map<MuscleId, { colour: Color; morph: number }>()
    for (const [id, meshes] of model.meshes) {
      const mesh = meshes[0] as Mesh
      from.set(id, { colour: (mesh.material as MeshStandardMaterial).color.clone(), morph: mesh.morphTargetInfluences![0] })
    }
    const to = new Color()
    s.animate((t) => {
      for (const [id, v] of Object.entries(visuals) as [MuscleId, { colour: string; morph: number }][]) {
        const start = from.get(id)
        if (!start) continue
        to.set(v.colour)
        setMuscleVisual(model, id, { colour: start.colour.clone().lerp(to, t), morph: start.morph + (v.morph - start.morph) * t })
      }
    }, COLOUR_MS)
  }, [visuals, variant])

  useEffect(() => {
    const s = stage.current
    if (!s?.model) return
    setSelectedMuscle(s.model, selected)
    s.render()
  }, [selected, variant])

  useEffect(() => {
    host.current?.querySelector('canvas')?.style.setProperty('touch-action', expanded ? 'none' : 'pan-y')
    if (!expanded) return
    document.body.classList.add('overflow-hidden')
    const onKeyDown = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false) }
    const onChange = () => { if (!document.fullscreenElement) setExpanded(false) }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('fullscreenchange', onChange)
    host.current?.focus()
    return () => {
      document.body.classList.remove('overflow-hidden')
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [expanded])

  function toggleExpanded() {
    if (expanded) {
      setExpanded(false)
      return
    }
    setExpanded(true)
    frame.current?.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
  }

  function view(v: View) {
    if (stage.current) placeCamera(stage.current, v, true)
  }

  function onKey(e: KeyboardEvent) {
    const s = stage.current
    if (!s) return
    const step = Math.PI / 12
    const moves: Record<string, [number, number, number]> = {
      ArrowLeft: [-step, 0, 1], ArrowRight: [step, 0, 1], ArrowUp: [0, -step / 2, 1], ArrowDown: [0, step / 2, 1],
      '+': [0, 0, 0.9], '=': [0, 0, 0.9], '-': [0, 0, 1.1],
    }
    const move = moves[e.key]
    if (!move) return
    e.preventDefault()
    const offset = s.camera.position.clone().sub(s.controls.target)
    const sph = new Spherical().setFromVector3(offset)
    sph.theta += move[0]
    sph.phi = Math.min(MAX_POLAR, Math.max(MIN_POLAR, sph.phi + move[1]))
    sph.radius = Math.min(s.controls.maxDistance, Math.max(s.controls.minDistance, sph.radius * move[2]))
    s.camera.position.copy(s.controls.target).add(new Vector3().setFromSpherical(sph))
    s.controls.update()
  }

  return (
    <div
      ref={frame}
      className={expanded ? 'fixed inset-0 z-[60] flex flex-col gap-2 bg-[#0a0a0a] p-[max(0.75rem,env(safe-area-inset-top))_0.75rem_max(0.75rem,env(safe-area-inset-bottom))]' : 'relative'}
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded || undefined}
      aria-label={expanded ? 'Muscle model, full screen' : undefined}
    >
      <div className={expanded ? 'relative flex-1 min-h-0' : 'relative'}>
      <div
        ref={host}
        tabIndex={0}
        role="group"
        aria-roledescription="3D model"
        aria-label="3D muscle model. Drag or use the arrow keys to turn it, pinch, scroll or use plus and minus to zoom, and tap a muscle to see its details."
        onKeyDown={onKey}
        className={`${expanded ? 'h-full' : 'h-[26rem] @3xl/app:h-[32rem]'} w-full rounded-3xl bg-[radial-gradient(ellipse_at_50%_40%,#232120_0%,#141414_70%)] outline-none focus-visible:ring-2 focus-visible:ring-[#d97756]`}
      />
      {!ready && <p className="absolute inset-0 flex items-center justify-center text-sm text-[#949494]">Loading the model…</p>}
      {expanded && selected && !detailsOpen && (
        <p className="absolute top-3 left-3 rounded-full bg-[#0a0a0a]/80 border border-[#2a2a2a] px-3 py-1.5 text-xs font-semibold text-[#f5f5f0]">
          {muscleDef(selected).name}
        </p>
      )}
      <div className="absolute top-3 right-3">
        <ViewButton onClick={toggleExpanded} label={expanded ? 'Exit full screen' : 'Full screen'}>
          {expanded ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
        </ViewButton>
      </div>
      <div className="absolute bottom-3 inset-x-3 flex justify-center gap-2">
        <ViewButton onClick={() => view('front')}>Front</ViewButton>
        <ViewButton onClick={() => view('back')}>Back</ViewButton>
        <ViewButton onClick={() => view('reset')} label="Reset view"><RotateCcw size={14} aria-hidden /></ViewButton>
      </div>
      </div>
      {expanded && (
        <section aria-label="Muscle details" className="shrink-0 flex flex-col gap-2 max-h-[45%] min-h-0">
          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            aria-expanded={detailsOpen}
            className="min-h-11 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#2a2a2a] bg-[#141414] text-xs font-semibold text-[#f5f5f0] hover:border-[#d97756]/60"
          >
            {detailsOpen ? <ChevronDown size={14} aria-hidden /> : <ChevronUp size={14} aria-hidden />}
            {detailsOpen ? 'Hide details' : 'Show details'}
          </button>
          {detailsOpen && (
            <div className="min-h-0 overflow-y-auto overscroll-contain rounded-3xl">
              {details ?? <p className="py-3 text-center text-sm text-[#949494]">Tap a muscle to see its details.</p>}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function ViewButton({ onClick, label, children }: { onClick: () => void; label?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="min-h-11 min-w-11 px-3 rounded-full bg-[#0a0a0a]/80 border border-[#2a2a2a] text-xs font-semibold text-[#f5f5f0] hover:border-[#d97756]/60 inline-flex items-center justify-center"
    >
      {children}
    </button>
  )
}

function placeCamera(s: Stage, v: View, smooth: boolean) {
  const model = s.model
  if (!model) return
  const target = new Vector3(0, model.height / 2, 0)
  const startTarget = s.controls.target.clone()
  const from = new Spherical().setFromVector3(s.camera.position.clone().sub(startTarget))
  if (!from.radius) from.set(START_DISTANCE, Math.PI * 0.47, 0)
  const radius = v === 'reset' ? START_DISTANCE : from.radius
  let theta = v === 'back' ? Math.PI : 0
  while (theta - from.theta > Math.PI) theta -= 2 * Math.PI
  while (from.theta - theta > Math.PI) theta += 2 * Math.PI
  const phi = Math.PI * 0.49
  const sph = new Spherical()
  s.animate((t) => {
    s.controls.target.lerpVectors(startTarget, target, t)
    sph.set(from.radius + (radius - from.radius) * t, from.phi + (phi - from.phi) * t, from.theta + (theta - from.theta) * t)
    s.camera.position.copy(s.controls.target).add(new Vector3().setFromSpherical(sph))
    s.controls.update()
  }, smooth ? VIEW_MS : 0)
}
