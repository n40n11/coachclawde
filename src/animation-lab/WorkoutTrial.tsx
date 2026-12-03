import { useEffect, useReducer, useState } from 'react'
import { ArrowLeft, Check, Plus } from 'lucide-react'
import { advance, begin, modes, sets, type Mode, type Trial } from './trial'
import type { LabEvent } from './scenario'
import { secondsToDisplay } from '../lib/dateUtils'
import './WorkoutTrial.css'

const cues: Record<Trial['phase'], LabEvent> = {
  warmup: 'start', ready: 'expiry', lift: 'active', rest: 'rest', hold: 'active', cooldown: 'setComplete', complete: 'complete',
}

export interface TrialOptions { reactive: boolean; sound: boolean }
export function TrialPicker({ start, results }: { start: (mode: Mode, options: TrialOptions) => void; results: Trial[] }) {
  const [mode, setMode] = useState<Mode>('quick')
  const [reactive, setReactive] = useState(true)
  const [sound, setSound] = useState(false)
  return <section className="lab-card lab-panel" id="workout-trials">
    <h2>Workout trials</h2>
    <label className="lab-field">Interaction style
      <select value={mode} onChange={e => setMode(e.target.value as Mode)}>
        {Object.entries(modes).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
      </select>
    </label>
    <p>{modes[mode].detail}</p>
    <label className="lab-pause"><input type="checkbox" checked={reactive} onChange={e => setReactive(e.target.checked)} /> Change particles with each phase</label>
    <label className="lab-pause"><input type="checkbox" checked={sound} onChange={e => setSound(e.target.checked)} /> Play transition tones</label>
    <button className="trial-primary" onClick={() => start(mode, { reactive, sound })}>Try workout</button>
    <small>Two squat sets and a timed plank. Practice log only.</small>
    {results.length > 0 && <div className="trial-results"><h3>Completed trials</h3>
      {results.map((r, i) => <p key={i}><b>{modes[r.mode].name}</b> · {r.taps} workout actions · {r.logs.join(' / ')} reps</p>)}
    </div>}
  </section>
}

export function WorkoutTrial({ mode, close, cue, finish }: {
  mode: Mode; close: () => void; cue: (event: LabEvent) => (() => void) | undefined; finish: (result: Trial) => void
}) {
  const [state, send] = useReducer(advance, mode, begin)
  const [now, setNow] = useState(Date.now)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('8')
  const { phase, index, deadline } = state
  const pending = phase === 'rest' && state.logs.length <= index
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  const timed = phase === 'rest' || phase === 'hold'

  useEffect(() => cue(cues[phase]), [phase, cue])
  useEffect(() => {
    if (!timed) return
    const sync = () => {
      const time = Date.now()
      setNow(time)
      if (!editing) send({ type: 'tick', now: time })
    }
    const interval = window.setInterval(sync, 150)
    document.addEventListener('visibilitychange', sync)
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', sync) }
  }, [timed, editing])

  const set = sets[index]
  const stageLabel = phase === 'rest' && seconds === 0 ? 'Rest complete' : { warmup: 'Warmup', ready: 'Ready when you are', lift: 'Working set', rest: 'Recovery', hold: 'Timed hold', cooldown: 'Cooldown', complete: 'Workout complete' }[phase]
  const heading = { warmup: 'Bodyweight squat', ready: set.name, lift: set.name, hold: set.name, rest: 'Rest', cooldown: 'Walk it out', complete: 'Nice work.' }[phase]
  const metric = timed ? secondsToDisplay(seconds) : {
    warmup: '5 easy reps', cooldown: 'Take a few easy steps', complete: state.logs.reduce((a, b) => a + b, 0) + ' reps · 12s hold',
    ready: set.target, lift: set.target, rest: '', hold: '',
  }[phase]
  const next = sets[index + 1]
  const action = { warmup: 'Finish warmup', ready: index === 2 ? 'Start 12s hold' : 'Start set', lift: mode === 'review' ? 'Rack & rest' : 'Log ' + set.target, rest: 'Ready now', cooldown: 'Finish trial', hold: '', complete: 'Compare trials' }[phase]
  function primary() {
    const time = Date.now()
    setNow(time)
    if (phase === 'complete') finish(state)
    else send({ type: 'primary', now: time })
  }
  function save(reps: number, time: number) {
    send({ type: 'adjust', reps, now: time })
    setEditing(false)
  }

  return <div className="workout-trial">
    <header><button onClick={phase === 'complete' ? () => finish(state) : close}><ArrowLeft size={18} />{phase === 'complete' ? 'Lab' : 'End trial'}</button><span>{modes[mode].name}</span></header>
    <div className="trial-glance">
      <p role="status">{stageLabel}{['ready', 'lift', 'hold'].includes(phase) && ' · ' + (index + 1) + ' of 3'}</p>
      <h2>{heading}</h2><strong>{metric}</strong>
    </div>
    <div className="trial-footer">
      {phase === 'rest' && next && <p>Next · <b>{next.name}</b> · {next.target}</p>}
      {editing ? <form onSubmit={e => { e.preventDefault(); save(Number(draft), Date.now()) }}>
        <label>Reps completed<input aria-label="Reps completed" autoFocus type="number" inputMode="numeric" min="0" max="99" step="1" required value={draft} onChange={e => setDraft(e.target.value)} /></label>
        <button type="submit">Save reps</button><button type="button" onClick={() => setEditing(false)}>Cancel</button>
      </form> : pending ? <div><p>How many reps?</p><div className="trial-counts">{[6, 7, 8].map(n => <button key={n} onClick={() => save(n, Date.now())}>{n}</button>)}<button onClick={() => { setDraft(''); setEditing(true) }}>Other</button></div></div>
      : action && <button className="trial-primary" onClick={primary}>{phase === 'lift' && <Check size={20} />}{action}</button>}
      {phase === 'rest' && <div className="trial-tools"><button onClick={() => send({ type: 'extend', now: Date.now() })}><Plus size={16} />15 sec</button>
        {!editing && !pending && <button onClick={() => { setDraft(String(state.logs[index])); setEditing(true) }}>Edit {state.logs[index]} reps</button>}</div>}
      {phase === 'complete' && <p>{state.taps} workout actions · {state.edits} corrections</p>}
    </div>
  </div>
}
