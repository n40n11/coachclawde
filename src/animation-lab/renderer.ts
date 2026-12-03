import { PerspectiveCamera, Scene, Vector2, WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { defaults } from './settings'
import type { LabSettings } from './settings'
import { createSimulation, loadSimulation } from './simulation'
import type { LabSimulation } from './simulation'

type Pending = { id: string; factory: NonNullable<Awaited<ReturnType<typeof loadSimulation>>> }
type Active = { id: string; simulation: LabSimulation }
type Frame = { fps: number; ms: number }
type Status = { text: string; failed?: boolean }

export function createRenderer(host: HTMLElement, reportFrame: (frame: Frame) => void, status: (status: Status) => void) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' })
  if (!context?.getExtension('EXT_color_buffer_float')) {
    throw new Error('This device needs WebGL 2 with floating-point render targets to run the lab.')
  }

  const renderer = new WebGLRenderer({ canvas, context })
  renderer.setClearColor(0x090707)
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    const details = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)]
    throw new Error(details.filter(Boolean).join('\n') || 'Unable to compile particle shader.')
  }

  const composer = new EffectComposer(renderer)
  const base = new RenderPass(new Scene(), new PerspectiveCamera())
  const overlay = new RenderPass(base.scene, base.camera)
  overlay.clear = false
  overlay.enabled = false
  const bloom = new UnrealBloomPass(new Vector2(1, 1), defaults.bloom, 0.3, 0.45)
  composer.addPass(base)
  composer.addPass(overlay)
  composer.addPass(bloom)
  host.append(canvas)

  let settings = defaults
  let active: Active | undefined
  let incoming: Active | undefined
  let pending: Pending | undefined
  let requested = ''
  let disposed = false
  let start = 0
  let lastRender = 0
  let lastTick = 0
  let elapsed = 0
  let sampleStart = 0
  let frames = 0
  let raf = 0
  let width = 0
  let height = 0
  let pixelRatio = 0
  const motion = matchMedia('(prefers-reduced-motion: reduce)')

  function resize() {
    const w = Math.max(1, host.clientWidth)
    const h = Math.max(1, host.clientHeight)
    if (w === width && h === height && pixelRatio === settings.scale) return
    width = w
    height = h
    pixelRatio = settings.scale
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(pixelRatio)
    composer.setSize(w, h)
    active?.simulation.resize(w, h)
    incoming?.simulation.resize(w, h)
  }

  function fail(message: string, error: unknown) {
    console.error(message, error)
    status({ text: message, failed: true })
  }

  async function select(id: string) {
    requested = id
    pending = undefined
    if (id === (incoming ?? active)?.id) {
      status({ text: incoming ? 'Morphing particles' : 'Simulation running' })
      return
    }
    status({ text: 'Loading simulation' })
    try {
      const factory = await loadSimulation(id)
      if (!factory) throw new Error('Unknown simulation ' + id)
      if (!disposed && requested === id) pending = { id, factory }
    } catch (error) {
      if (!disposed && requested === id) fail('Unable to load this simulation.', error)
    }
  }

  function activate(simulation: Active) {
    active?.simulation.dispose()
    renderer.domElement.style.touchAction = 'none'
    active = simulation
    incoming = undefined
    overlay.enabled = false
    simulation.simulation.blend(null, 1)
    base.scene = simulation.simulation.scene
    base.camera = simulation.simulation.camera
    if (requested === simulation.id) status({ text: 'Simulation running' })
  }

  function draw(time: number) {
    resize()
    if (pending && !incoming) {
      const { id, factory } = pending
      pending = undefined
      try {
        const next = { id, simulation: createSimulation(factory, renderer, width, height) }
        if (!active || motion.matches) {
          activate(next)
        } else {
          active.simulation.interactive(false)
          incoming = next
          start = time
          overlay.scene = next.simulation.scene
          overlay.camera = next.simulation.camera
          overlay.enabled = true
          status({ text: 'Morphing particles' })
        }
      } catch (error) {
        fail('Unable to start this simulation.', error)
      }
    }

    if (!active) return false
    if (!settings.paused) elapsed += Math.min((time - lastTick) / 1000, 0.1)
    active.simulation.update(settings, elapsed, pixelRatio)
    if (incoming) {
      const progress = Math.min(1, (time - start) / 840)
      const mix = progress * progress * (3 - 2 * progress)
      incoming.simulation.update(settings, elapsed, pixelRatio)
      if (progress === 1) {
        activate(incoming)
      } else {
        active.simulation.capture()
        incoming.simulation.capture()
        active.simulation.blend(incoming.simulation.positions.texture, 1 - mix)
        incoming.simulation.blend(active.simulation.positions.texture, mix)
      }
    }

    bloom.strength = settings.bloom
    bloom.enabled = settings.bloom > 0
    composer.render()
    return true
  }

  function frame(time: number) {
    raf = requestAnimationFrame(frame)
    if (document.hidden) {
      lastRender = sampleStart = frames = 0
      return
    }

    const interval = settings.limit ? 1000 / settings.limit : 0
    const delta = time - lastRender
    if (delta < interval - 0.5) return
    lastRender = interval && lastRender && delta < interval * 2
      ? time - Math.max(0, delta - interval)
      : time
    try {
      if (draw(time)) {
        sampleStart ||= time
        const duration = time - sampleStart
        if (duration >= 750) {
          reportFrame({ fps: Math.round(frames * 1000 / duration), ms: duration / frames })
          frames = 0
          sampleStart = time
        }
        frames++
      }
      lastTick = time
    } catch (error) {
      cancelAnimationFrame(raf)
      fail('Particle rendering stopped. Retry to restart the renderer.', error)
    }
  }

  function contextLost(event: Event) {
    event.preventDefault()
    cancelAnimationFrame(raf)
    status({ text: 'WebGL context lost. Retry to restart the renderer.', failed: true })
  }

  canvas.addEventListener('webglcontextlost', contextLost)
  raf = requestAnimationFrame(frame)
  return {
    select,
    configure(next: LabSettings) {
      settings = next
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      canvas.removeEventListener('webglcontextlost', contextLost)
      active?.simulation.dispose()
      incoming?.simulation.dispose()
      bloom.dispose()
      composer.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
