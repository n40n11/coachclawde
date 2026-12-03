import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { Activity, ArrowDown, ArrowLeft, ArrowUp, Maximize, Minimize, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useFlick } from '../hooks/useFlick'
import { useModal } from '../hooks/useModal'
import { createRenderer } from '../animation-lab/renderer'
import { events, getRestFrame, REST_SECONDS } from '../animation-lab/scenario'
import type { LabEvent } from '../animation-lab/scenario'
import { defaults, PARTICLES } from '../animation-lab/settings'
import type { LabSettings } from '../animation-lab/settings'
import { simulations } from '../animation-lab/simulation'
import license from '../animation-lab/upstream/LICENSE.txt?raw'
import { TrialPicker, WorkoutTrial } from '../animation-lab/WorkoutTrial'
import { scheduleEarcon, unlockAudio } from '../lib/audioCues'
import type { TrialOptions } from '../animation-lab/WorkoutTrial'
import type { Mode, Trial } from '../animation-lab/trial'
import './AnimationLab.css'

const layouts = { full: 'Full screen', rest: 'Rest bar', dock: 'Workout dock' } as const
type Layout = keyof typeof layouts
const initialSimulation = 'torus-knot'

function ExpandedStage({ panel, close }: { panel: RefObject<HTMLElement | null>; close: () => void }) {
  useModal(panel, { onEscape: close })
  return null
}

function Range({ label, value, min, max, step, unit = '', onChange }: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit?: string
  onChange: (value: number) => void
}) {
  return (
    <label className="lab-range">
      <span>{label}<span className="lab-range-value" aria-hidden="true">{value.toLocaleString()}{unit}</span></span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(e.target.valueAsNumber)} />
    </label>
  )
}

export function AnimationLab() {
  useDocumentTitle('Animation lab')
  const [simulation, setSimulation] = useState(initialSimulation)
  const [event, setEvent] = useState<LabEvent>()
  const [deadline, setDeadline] = useState<number>()
  const [seconds, setSeconds] = useState(0)
  const [layout, setLayout] = useState<Layout>('full')
  const [expanded, setExpanded] = useState(false)
  const [settings, setSettings] = useState(defaults)
  const [frame, setFrame] = useState<{ fps: number; ms: number }>()
  const [status, setStatus] = useState<{ text: string; failed?: boolean }>({ text: 'Loading simulation' })
  const [retry, setRetry] = useState(0)
  const [trialMode, setTrialMode] = useState<Mode>()
  const [results, setResults] = useState<Trial[]>([])
  const trialSimulation = useRef(initialSimulation)
  const trialOptions = useRef<TrialOptions>({ reactive: true, sound: false })
  const trialCue = useCallback((phase: LabEvent) => {
    setSimulation(!trialOptions.current.reactive || phase === 'active' ? trialSimulation.current : events[phase].simulation)
    if (trialOptions.current.sound) {
      return scheduleEarcon(phase === 'complete' ? 'done' : phase === 'rest' ? 'recover' : 'pip', 0, { vibrate: false }).cancel
    }
  }, [])
  function closeTrial() {
    setTrialMode(undefined)
    setExpanded(false)
    setSimulation(trialSimulation.current)
  }
  const panel = useRef<HTMLElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const renderer = useRef<ReturnType<typeof createRenderer> | null>(null)

  useEffect(() => {
    if (!host.current) return
    try {
      const engine = createRenderer(host.current, setFrame, setStatus)
      renderer.current = engine
      return () => {
        renderer.current = null
        engine.dispose()
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Unable to start WebGL.'
      const frame = requestAnimationFrame(() => setStatus({ text, failed: true }))
      return () => cancelAnimationFrame(frame)
    }
  }, [retry])

  useEffect(() => {
    void renderer.current?.select(simulation)
  }, [simulation, retry])

  useEffect(() => {
    renderer.current?.configure(trialMode && matchMedia('(prefers-reduced-motion: reduce)').matches ? { ...settings, paused: true } : settings)
  }, [settings, retry, trialMode])

  useEffect(() => {
    if (deadline === undefined) return
    const timer = window.setInterval(() => {
      const rest = getRestFrame(deadline, performance.now())
      setSeconds(rest.seconds)
      if (rest.expired) {
        clearInterval(timer)
        setDeadline(undefined)
        setEvent('expiry')
        setSimulation(events.expiry.simulation)
      }
    }, 100)
    return () => clearInterval(timer)
  }, [deadline])

  function run(next: LabEvent, time: number) {
    setEvent(next)
    setSimulation(events[next].simulation)
    setSeconds(next === 'rest' ? REST_SECONDS : 0)
    setDeadline(next === 'rest' ? time + REST_SECONDS * 1000 : undefined)
  }

  function changeLayout(next: Layout) {
    setLayout(next)
    if (next !== 'full') setExpanded(false)
  }

  const flick = useFlick(layout === 'full'
    ? { down: () => changeLayout('rest') }
    : layout === 'rest'
      ? { left: () => changeLayout('dock'), up: () => changeLayout('full') }
      : { right: () => changeLayout('rest'), up: () => changeLayout('full') })
  const flickOffset = flick.dragging ? 'translate(' + flick.x * 0.42 + 'px, ' + flick.y * 0.42 + 'px)' : undefined
  const simulationName = simulations.find(({ id }) => id === simulation)?.name
  const adjust = <K extends keyof LabSettings>(key: K, value: LabSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }))

  return (
    <main className="animation-lab" tabIndex={-1}>
      <header className="lab-header">
        <Link to="/workout" className="lab-back"><ArrowLeft size={15} /> Coach Clawde</Link>
        <h1>Animation lab</h1>
        <p>Explore how particles respond throughout a workout.</p>
      </header>

      <div className="lab-grid">
        <div className="lab-preview-column">
          <section className="lab-card lab-preview" aria-label="Simulation preview">
            <div className="lab-preview-toolbar">
              <div className="lab-layouts" aria-label="Preview configuration" role="group">
                {(Object.keys(layouts) as Layout[]).map((mode) => (
                  <button type="button" key={mode} aria-pressed={layout === mode} onClick={() => changeLayout(mode)}>
                    {layouts[mode]}
                  </button>
                ))}
              </div>
              <span className="lab-fps" aria-label="Rendered frames per second">
                <Activity size={14} aria-hidden="true" /> {frame?.fps ?? '—'} FPS
              </span>
            </div>
            <div className="lab-stage-well">
              <section ref={panel} className="lab-stage" data-layout={layout} data-expanded={expanded}
                tabIndex={expanded ? -1 : undefined} role={expanded ? 'dialog' : undefined}
                aria-modal={expanded || undefined} aria-label="Particle stage">
                {expanded && <ExpandedStage panel={panel} close={trialMode ? closeTrial : () => setExpanded(false)} />}
                <div ref={host} className="lab-canvas" aria-hidden="true" />
                {trialMode ? <WorkoutTrial mode={trialMode} cue={trialCue} close={closeTrial} finish={result => {
                  setResults(previous => [...previous, result])
                  closeTrial()
                }} /> : <>
                <div className="lab-stage-handle" {...flick.handlers} style={{ transform: flickOffset }}>
                  <button type="button" onClick={() => changeLayout(layout === 'full' ? 'rest' : 'full')}
                    aria-label={layout === 'full' ? 'Minimise to rest bar' : 'Restore full screen preview'}>
                    {layout === 'full' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
                  </button>
                </div>
                <div className="lab-stage-info">
                  <span role="status">{event ? events[event].label : 'Simulation'}</span>
                  <strong>{event === 'rest' ? '0:' + String(seconds).padStart(2, '0') : simulationName}</strong>
                </div>
                {layout === 'full' && (
                  <button type="button" className="lab-expand" onClick={() => setExpanded(!expanded)}
                    aria-label={expanded ? 'Exit expanded preview' : 'Expand preview'}>
                    {expanded ? <Minimize size={18} /> : <Maximize size={18} />}
                  </button>
                )}
                </>}
              </section>
            </div>
            <div className="lab-preview-footer">
              <span className={status.failed ? 'lab-error' : ''} role="status">{status.text}</span>
              {status.failed ? (
                <button type="button" onClick={() => { setFrame(undefined); setRetry((value) => value + 1) }}>Retry</button>
              ) : (
                <span>{layout === 'full' ? 'Swipe handle down' : layout === 'rest' ? 'Swipe handle left to dock' : 'Swipe handle right for rest bar'}</span>
              )}
            </div>
          </section>

          <TrialPicker results={results} start={(mode, options) => {
            trialOptions.current = options
            if (options.sound) unlockAudio()
            trialSimulation.current = simulation
            setDeadline(undefined)
            setEvent(undefined)
            setTrialMode(mode)
            setLayout('full')
            setExpanded(true)
          }} />
          <section className="lab-card lab-panel">
            <h2>Workout events</h2>
            <div className="lab-events">
              {(Object.keys(events) as LabEvent[]).map((key) => (
                <button type="button" aria-pressed={event === key} key={key} onClick={(e) => run(key, e.timeStamp)}>
                  {events[key].label}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="lab-controls">
          <section className="lab-card lab-panel">
            <div className="lab-panel-heading">
              <h2>Particles</h2>
              <button type="button" className="lab-reset" onClick={() => setSettings(defaults)} aria-label="Reset particle and performance settings">
                <RotateCcw size={14} /> Reset
              </button>
            </div>
            <label className="lab-field">
              Danlex simulation
              <select value={simulation} onChange={(e) => setSimulation(e.target.value)}>
                {simulations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <div className="lab-ranges">
              <Range label="Particles drawn" value={settings.count} min={4096} max={PARTICLES} step={4096} onChange={(value) => adjust('count', value)} />
              <Range label="Speed" value={settings.speed} min={0.1} max={3} step={0.05} unit="×" onChange={(value) => adjust('speed', value)} />
              <Range label="Size" value={settings.size} min={0.25} max={4} step={0.05} unit="×" onChange={(value) => adjust('size', value)} />
              <Range label="Bloom" value={settings.bloom} min={0} max={2} step={0.05} onChange={(value) => adjust('bloom', value)} />
              <Range label="Deformation" value={settings.deformation} min={0} max={1} step={0.05} onChange={(value) => adjust('deformation', value)} />
            </div>
            <label className="lab-colour">
              Colour
              <span><span aria-hidden="true">{settings.colour}</span><input type="color" value={settings.colour} onChange={(e) => adjust('colour', e.target.value)} /></span>
            </label>
          </section>

          <section className="lab-card lab-panel">
            <div className="lab-panel-heading">
              <h2>Mobile performance</h2>
              <span className="lab-frame-time">{frame ? frame.ms.toFixed(1) + ' ms/frame' : '— ms/frame'}</span>
            </div>
            <div className="lab-presets" role="group" aria-label="Performance presets">
              <button type="button" onClick={() => setSettings({ ...settings, count: 16_384, scale: 0.5, bloom: 0, limit: 30 })}>Low power</button>
              <button type="button" onClick={() => setSettings({ ...settings, count: defaults.count, scale: defaults.scale, bloom: defaults.bloom, limit: defaults.limit })}>Full quality</button>
            </div>
            <Range label="Render scale" value={settings.scale} min={0.25} max={1.5} step={0.05} unit="×" onChange={(value) => adjust('scale', value)} />
            <label className="lab-field">
              Frame cap
              <select value={settings.limit} onChange={(e) => adjust('limit', Number(e.target.value))}>
                <option value={0}>Display refresh rate</option>
                <option value={60}>60 FPS</option>
                <option value={30}>30 FPS</option>
                <option value={20}>20 FPS</option>
              </select>
            </label>
            <label className="lab-pause"><input type="checkbox" checked={settings.paused} onChange={(e) => adjust('paused', e.target.checked)} /> Pause simulation</label>
          </section>
        </div>
      </div>

      <details className="lab-credit">
        <summary>Danlex Particles · MIT licence</summary>
        <pre>{license}</pre>
      </details>
    </main>
  )
}
