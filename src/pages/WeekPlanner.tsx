import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/useAppStore'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/shared/Button'
import { ConfirmDialog } from '../components/shared/ConfirmDialog'
import { BottomSheet, SheetCloseButton } from '../components/shared/BottomSheet'
import { Card, CardSection } from '../components/shared/Card'
import { ChoiceChip, ChoiceGroup } from '../components/shared/Choice'
import { buildConvertPlanPrompt, buildModifyPlanPrompt, buildWeekPlanPrompt } from '../lib/promptBuilder'
import { importPlan, placePlan, type PlacedPlan } from '../lib/planImport'
import {
  WEEK_DAYS_MON,
  addDays,
  getNextMonday,
  isDayPastThisWeek,
  resolveWeekStart,
  toLocalISODate,
} from '../lib/weekUtils'
import type { DayOfWeek } from '../types'
import { Copy, Check, Download, AlertCircle, CalendarClock, ExternalLink, Repeat, PencilLine, ClipboardPaste, Wand2 } from 'lucide-react'
import { OpenClaudeButton } from '../components/shared/OpenClaudeButton'
import { openClaudeApp } from '../lib/openClaude'
import { format } from 'date-fns'
import { latestPlan, orderMethods, repeatPlan, repeatTargetMonday, type PlanMethod } from '../lib/planMethods'
import { useSettingsStore } from '../store/useSettingsStore'
import { formatSessionDate } from '../lib/dateUtils'
import type { LucideIcon } from 'lucide-react'
import { trainingSetup } from '../lib/trainingSetup'

const SESSION_LENGTH_OPTIONS = [30, 45, 60, 75, 90] as const

export function WeekPlanner() {
  const navigate = useNavigate()
  const { getCurrentWeekPlan, weekPlans, addWeekPlan, updateWeekPlan, profile, loggedSessions } = useAppStore()
  const lastMethod = useSettingsStore((s) => s.lastPlanMethod)
  const setLastMethod = useSettingsStore((s) => s.setLastPlanMethod)

  const today = new Date()
  const seedPlan = getCurrentWeekPlan()
  const tracker = !!profile.goal?.tracker
  // The plan "last week" refers to, for repeating or modifying.
  const [previous] = useState(() => latestPlan(weekPlans))
  const [method, setMethod] = useState<PlanMethod>(() => {
    const m = lastMethod ?? (tracker ? 'convert' : 'generate')
    return (m === 'repeat' || m === 'modify') && !previous ? 'generate' : m
  })

  const [selectedDays, setSelectedDays] = useState<DayOfWeek[]>(seedPlan?.availableDays ?? [])
  const [notes, setNotes] = useState(seedPlan?.userNotes ?? '')
  // What to change (modify) and the pasted plan (convert) are kept apart from
  // the generate notes, so switching method never mixes them up.
  const [changes, setChanges] = useState('')
  const [pasted, setPasted] = useState('')
  // Target minutes per session: the current plan's average, so a replan
  // keeps the same length by default.
  const [sessionMinutes, setSessionMinutes] = useState<number>(() => {
    const mins = seedPlan?.sessions.map((s) => s.estimatedMinutes).filter((m) => m > 0) ?? []
    if (!mins.length) return trainingSetup(profile).sessionMinutes
    const avg = mins.reduce((a, b) => a + b, 0) / mins.length
    return SESSION_LENGTH_OPTIONS.reduce<number>((best, o) => (Math.abs(o - avg) < Math.abs(best - avg) ? o : best), 60)
  })
  // Whether the athlete has explicitly opted to plan next week (e.g. they want
  // to train on a weekday that has already passed this week).
  const [planNextWeek, setPlanNextWeek] = useState(
    seedPlan ? seedPlan.weekStartDate === toLocalISODate(getNextMonday(today)) : false
  )
  // Day pending a "this will move the plan to next week" confirmation.
  const [confirmDay, setConfirmDay] = useState<DayOfWeek | null>(null)
  const [showPrompt, setShowPrompt] = useState(false)
  const [promptText, setPromptText] = useState('')
  const [copied, setCopied] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [importJson, setImportJson] = useState('')
  const [importError, setImportError] = useState('')
  const [importing, setImporting] = useState(false)
  // Warnings from the last import try (dates moved into the week): shown, then a second tap imports.
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  // Generate hands off to the Claude app; these track that round trip.
  const [launching, setLaunching] = useState(false)
  const [appMissing, setAppMissing] = useState(false)
  const [awaitingImport, setAwaitingImport] = useState(false)

  // Coming back from the Claude app with a plan to paste: open the import
  // sheet straight away so it's one tap to paste.
  useEffect(() => {
    if (!awaitingImport) return
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return
      setAwaitingImport(false)
      setShowPrompt(false)
      setShowImport(true)
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [awaitingImport])

  // The Monday the plan targets. Days already past this week force next week;
  // otherwise the plan stays in the current week.
  const weekStart = resolveWeekStart(selectedDays, today, planNextWeek)
  const weekEnd = addDays(weekStart, 6)
  const weekLabel = `${format(weekStart, 'dd MMM')} – ${format(weekEnd, 'dd MMM')}`
  const weekStartISO = toLocalISODate(weekStart)
  // A plan already exists for the *target* week — importing replaces it.
  const existingPlan = weekPlans.find((p) => p.weekStartDate === weekStartISO)

  function toggleDay(day: DayOfWeek) {
    const alreadySelected = selectedDays.includes(day)
    // Picking a day that has already passed this week is only possible next
    // week — confirm the shift before selecting it.
    if (!planNextWeek && !alreadySelected && isDayPastThisWeek(day, today)) {
      setConfirmDay(day)
      return
    }
    setSelectedDays((prev) =>
      alreadySelected ? prev.filter((d) => d !== day) : [...prev, day]
    )
  }

  function confirmPlanNextWeek() {
    if (!confirmDay) return
    setPlanNextWeek(true)
    setSelectedDays((prev) => (prev.includes(confirmDay) ? prev : [...prev, confirmDay]))
    setConfirmDay(null)
  }

  function switchToThisWeek() {
    setPlanNextWeek(false)
    // Drop any selected days that have already passed this week.
    setSelectedDays((prev) => prev.filter((d) => !isDayPastThisWeek(d, today)))
  }

  function chooseMethod(m: PlanMethod) {
    setMethod(m)
    // Modifying or converting a week starts from last week's days.
    if ((m === 'modify' || m === 'convert') && !selectedDays.length && previous) {
      setSelectedDays(previous.availableDays.filter((d) => planNextWeek || !isDayPastThisWeek(d, today)))
    }
  }

  function buildPrompt() {
    setLastMethod(method)
    const prompt = method === 'convert'
      ? buildConvertPlanPrompt(pasted, selectedDays, weekStart, profile)
      : method === 'modify' && previous
        ? buildModifyPlanPrompt(previous, changes, selectedDays, weekStart, profile)
        : buildWeekPlanPrompt(selectedDays, notes, sessionMinutes, existingPlan, weekStart, profile, loggedSessions)
    setPromptText(prompt)
    return prompt
  }

  async function copyPrompt(prompt: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
      return true
    } catch {
      // Clipboard may be unavailable (e.g. insecure context).
      setCopied(false)
      return false
    }
  }

  /**
   * One tap: build the prompt, copy it, and jump straight into the Claude app
   * so the athlete only has to paste. Falls back to the prompt sheet (with a
   * claude.ai link) when the clipboard or the app isn't available.
   */
  async function handleGeneratePrompt() {
    const prompt = buildPrompt()
    setAppMissing(false)
    const copiedOk = await copyPrompt(prompt)
    if (!copiedOk) {
      setShowPrompt(true)
      return
    }
    setLaunching(true)
    const opened = await openClaudeApp(prompt)
    setLaunching(false)
    // Always leave the prompt sheet up behind the hand-off: "opened" is only a
    // guess (on desktop, the browser's "Open Claude?" dialog counts), so the
    // athlete needs the prompt and the claude.ai link if they cancel.
    setAppMissing(!opened)
    setShowPrompt(true)
    if (opened) setAwaitingImport(true)
  }

  /** Show the prompt instead of launching Claude (e.g. to paste elsewhere). */
  async function handleShowPrompt() {
    const prompt = buildPrompt()
    setAppMissing(false)
    setShowPrompt(true)
    await copyPrompt(prompt)
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(promptText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function flashCopied() {
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  /** Saves a plan placed on its week (lib/planImport): it replaces the week's plan or adds one. */
  function savePlaced({ plan, replaces }: PlacedPlan) {
    if (replaces) updateWeekPlan(replaces, plan)
    else addWeekPlan(plan)
    navigate('/')
  }

  function handleImport() {
    setImportError('')
    setImporting(true)
    try {
      const placed = importPlan(importJson, {
        weekStart: weekStartISO,
        days: selectedDays,
        notes: method === 'generate' ? notes : '',
        plans: weekPlans,
        logs: loggedSessions,
      })
      // Show what was changed once; the next tap imports it.
      const seen = placed.warnings.join('\n') === importWarnings.join('\n')
      if (placed.warnings.length && !seen) {
        setImportWarnings(placed.warnings)
        return
      }
      setShowImport(false)
      setLastMethod(method)
      savePlaced(placed)
    } catch (e: unknown) {
      setImportError(e instanceof Error ? e.message : 'Invalid JSON')
    } finally {
      setImporting(false)
    }
  }

  // Repeat: last week's plan, moved on a week. No Claude round trip.
  const repeatMonday = previous ? repeatTargetMonday(previous, today) : null
  const repeatWeekISO = repeatMonday ? toLocalISODate(repeatMonday) : ''
  const repeatReplaces = !!repeatWeekISO && weekPlans.some((p) => p.weekStartDate === repeatWeekISO)
  function handleRepeat() {
    if (!previous || !repeatMonday) return
    setLastMethod('repeat')
    const copy = repeatPlan(previous, repeatMonday)
    savePlaced(placePlan(copy, {
      weekStart: repeatWeekISO, days: copy.availableDays, notes: copy.userNotes, plans: weekPlans, logs: loggedSessions,
    }))
  }

  const dayIndex = (day: DayOfWeek) => WEEK_DAYS_MON.indexOf(day)
  const orderedDays = [...selectedDays].sort((a, b) => dayIndex(a) - dayIndex(b))

  return (
    <div className="flex flex-col min-h-svh bg-[#0a0a0a] pb-edge">
      <PageHeader
        title="Plan Your Week"
        subtitle={weekLabel}
        backTo="/"
      />

      <div className="flex flex-col gap-5 px-4 pt-4">
        <MethodPicker
          methods={orderMethods(lastMethod)}
          last={lastMethod}
          selected={method}
          hasPrevious={!!previous}
          onSelect={chooseMethod}
        />

        {method === 'repeat' && previous && (
          <Card>
            <CardSection className="flex flex-col gap-3">
              <p className="text-sm text-[#a8a29e]">
                Copies the week of {format(new Date(`${previous.weekStartDate}T00:00:00`), 'dd MMM')} onto the week of{' '}
                <span className="text-[#f5f5f0] font-medium">{repeatMonday && format(repeatMonday, 'dd MMM')}</span>: same sessions, exercises and weights.
              </p>
              <ul className="flex flex-col gap-1.5">
                {repeatPlan(previous, repeatMonday!).sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#1a1a1a] border border-[#2a2a2a] px-3.5 py-2.5">
                    <span className="text-sm text-[#f5f5f0] truncate">{s.title}</span>
                    <span className="text-xs text-[#949494] shrink-0">{formatSessionDate(s.date)}</span>
                  </li>
                ))}
              </ul>
              {repeatReplaces && (
                <p className="flex items-start gap-2 text-xs text-[#d97756]">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  You already have a plan for that week. Repeating replaces it (sessions you've finished stay).
                </p>
              )}
              <Button onClick={handleRepeat} fullWidth size="lg">
                <Repeat size={18} />
                Repeat last week
              </Button>
            </CardSection>
          </Card>
        )}

        {method !== 'repeat' && <>
        {/* Day selector */}
        <Card>
          <CardSection>
            <ChoiceGroup legend="Which days can you train?" legendClassName="block text-sm font-medium text-[#a8a29e] mb-4" className="flex justify-between gap-1.5">
              {WEEK_DAYS_MON.map((day) => {
                const selected = selectedDays.includes(day)
                // Days earlier than today can't be trained this week, so dim
                // them — ticking one prompts to move the plan to next week.
                const past = !planNextWeek && isDayPastThisWeek(day, today)
                return (
                  <ChoiceChip
                    key={day}
                    type="checkbox"
                    name="plan-days"
                    value={day}
                    checked={selected}
                    onChange={() => toggleDay(day)}
                    className={`
                      aspect-square flex-1 flex items-center justify-center rounded-full text-sm font-semibold transition-all duration-150
                      ${selected
                        ? 'bg-accent-fill text-white shadow-lg shadow-[#d97756]/25 scale-105'
                        : past
                          ? 'bg-[#141414] text-[#858585] border border-[#222] hover:text-[#a8a29e]'
                          : 'bg-[#1a1a1a] text-[#949494] border border-[#2a2a2a] hover:bg-[#222] hover:text-[#a8a29e]'
                      }
                    `}
                  >
                    {/* One letter on screen; the full day (and whether it's gone) for screen readers. */}
                    <span aria-hidden>{day[0]}</span>
                    <span className="sr-only">{DAY_NAME[day]}{past ? ', already passed this week' : ''}</span>
                  </ChoiceChip>
                )
              })}
            </ChoiceGroup>
            {orderedDays.length > 0 && (
              <p className="text-xs text-[#949494] mt-3 text-center">
                {orderedDays.length} day{orderedDays.length !== 1 ? 's' : ''} selected: {orderedDays.join(', ')}
              </p>
            )}
            {planNextWeek && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-[#161616] border border-[#2a2a2a] px-3 py-2.5">
                <span className="flex items-center gap-2 text-xs text-[#a8a29e]">
                  <CalendarClock size={14} className="text-[#d97756]" aria-hidden />
                  Planning for next week
                </span>
                <button
                  type="button"
                  onClick={switchToThisWeek}
                  className="text-xs font-medium text-[#d97756] hover:underline"
                >
                  Plan this week
                </button>
              </div>
            )}
          </CardSection>
        </Card>

        {/* Session length */}
        {method === 'generate' && <Card>
          <CardSection>
            {/* Equal-width chips that wrap to a second row at large text sizes. */}
            <ChoiceGroup legend="How long per session?" legendClassName="block text-sm font-medium text-[#a8a29e] mb-3" className="grid grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))] gap-1.5">
              {SESSION_LENGTH_OPTIONS.map((mins) => (
                <ChoiceChip
                  key={mins}
                  name="session-length"
                  value={String(mins)}
                  checked={sessionMinutes === mins}
                  onChange={() => setSessionMinutes(mins)}
                  className={`
                    rounded-xl py-2 text-sm font-semibold text-center transition-all duration-150
                    ${sessionMinutes === mins
                      ? 'bg-accent-fill text-white shadow-lg shadow-[#d97756]/25'
                      : 'bg-[#1a1a1a] text-[#949494] border border-[#2a2a2a] hover:bg-[#222] hover:text-[#a8a29e]'
                    }
                  `}
                >
                  {mins}<span aria-hidden>m</span><span className="sr-only"> minutes</span>
                </ChoiceChip>
              ))}
            </ChoiceGroup>
          </CardSection>
        </Card>}

        {/* Notes: context (generate), the changes (modify) or the pasted plan (convert) */}
        <Card>
          <CardSection>
            <label htmlFor="plan-notes" className="block text-sm font-medium text-[#a8a29e] mb-3">
              {method === 'convert' ? 'Paste this week of your plan' : method === 'modify' ? 'What should change from last week?' : 'Any extra context for Clawde?'}
            </label>
            <textarea
              id="plan-notes"
              value={method === 'convert' ? pasted : method === 'modify' ? changes : notes}
              onChange={(e) => (method === 'convert' ? setPasted : method === 'modify' ? setChanges : setNotes)(e.target.value)}
              placeholder={method === 'convert'
                ? 'e.g. Mon: Squat 5 × 5 @ 100kg, RDL 3 × 8. Wed: Bench 5 × 5, rows 4 × 10. Fri: Deadlift 3 × 3.'
                : method === 'modify'
                  ? 'e.g. Add 2.5kg to the main lifts, swap leg press for hack squat, make Friday 45 minutes.'
                  : 'e.g. Going out Wednesday night, make Thursday light. Left shoulder feeling tight this week.'}
              rows={method === 'generate' ? 3 : 6}
              className="w-full bg-[#1a1a1a] border border-[#666666] rounded-2xl px-4 py-3 text-base text-[#f5f5f0] placeholder-[#858585] resize-y field-sizing-content min-h-24 max-h-[50svh] focus:outline-none focus:border-[#d97756] focus:ring-1 focus:ring-[#d97756] transition-colors"
            />
          </CardSection>
        </Card>

        {/* Action buttons */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Button
              onClick={handleGeneratePrompt}
              disabled={selectedDays.length === 0 || (method === 'convert' && !pasted.trim()) || (method === 'modify' && !changes.trim())}
              loading={launching}
              fullWidth
              size="lg"
            >
              {!launching && <ExternalLink size={18} />}
              {launching ? 'Opening Claude…' : method === 'convert' ? 'Convert with Claude' : method === 'modify' ? 'Modify with Claude' : 'Generate & Open Claude'}
            </Button>
            <button
              onClick={handleShowPrompt}
              disabled={selectedDays.length === 0}
              className="self-center text-xs text-[#949494] hover:text-[#a8a29e] py-1.5 px-3 disabled:opacity-40"
            >
              or just copy the prompt
            </button>
          </div>

          {existingPlan && (
            <div className="bg-[#d97756]/10 rounded-2xl border border-[#d97756]/20 px-4 py-3 flex items-start gap-3">
              <AlertCircle size={16} className="text-[#d97756] mt-0.5 shrink-0" />
              <p className="text-xs text-[#d97756]">
                You already have a plan for {planNextWeek ? 'next' : 'this'} week. Importing a new one will replace it.
              </p>
            </div>
          )}

          <Button variant="secondary" onClick={() => setShowImport(true)} fullWidth>
            <Download size={18} />
            Import Plan from Claude
          </Button>
        </div>

        </>}

        {/* How it works */}
        {method === 'generate' && (
        <div className="rounded-2xl bg-[#161616] border border-[#2a2a2a] p-4">
          <h2 className="text-xs font-semibold text-[#949494] uppercase tracking-widest mb-3">How it works</h2>
          <ol className="flex flex-col gap-2.5">
            {[
              ['1', 'Select your training days above'],
              ['2', 'Pick a session length and add any notes (injuries, events, energy)'],
              ['3', 'Tap Generate — the Claude app opens with your prompt (profile, recent history, rules) ready to send'],
              ['4', 'Send it (if the chat is empty, just paste — the prompt is on your clipboard too)'],
              ['5', 'Copy the JSON Claude replies with, come back, and paste it into the import sheet'],
            ].map(([n, text]) => (
              <li key={n} className="flex items-start gap-3">
                <span aria-hidden className="w-5 h-5 rounded-full bg-[#d97756]/15 text-[#d97756] text-2xs font-bold flex items-center justify-center shrink-0 mt-0.5">{n}</span>
                <p className="text-sm text-[#949494]">{text}</p>
              </li>
            ))}
          </ol>
        </div>
        )}
      </div>

      {/* Prompt Modal */}
      {showPrompt && (
        <BottomSheet label="Claude prompt" onClose={() => setShowPrompt(false)}>
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-[#f5f5f0]">
                {appMissing ? "Claude app didn't open" : 'Claude Prompt Ready'}
              </h2>
              {/* Always in the page, so "Copied" is announced. */}
              <span role="status" className="flex items-center gap-1 text-xs font-medium text-emerald-400">
                {copied && <><Check size={13} aria-hidden /> Copied</>}
              </span>
            </div>
            <SheetCloseButton onClose={() => setShowPrompt(false)} />
          </div>
          <p className="text-xs text-[#949494] px-5 pb-3">
            {appMissing
              ? 'Your prompt is copied. Open Claude in your browser (or try the app again) — it should be filled in; if not, paste it.'
              : copied
                ? 'Copied to your clipboard — paste it into Claude.'
                : 'Copy this and paste it into Claude.'}
          </p>
          <div className="flex-1 overflow-y-auto mx-4 mb-4">
            <pre className="bg-[#0a0a0a] rounded-2xl border border-[#2a2a2a] p-4 text-xs text-[#a8a29e] whitespace-pre-wrap font-mono leading-relaxed">
              {promptText}
            </pre>
          </div>
          <div className="px-4 pb-edge pt-2 flex flex-col gap-2">
            <OpenClaudeButton
              text={promptText}
              onCopied={flashCopied}
              appMissing={appMissing}
              onOpened={() => setAwaitingImport(true)}
            />
            <Button variant="ghost" onClick={handleCopy} fullWidth>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copied!' : 'Copy again'}
            </Button>
          </div>
        </BottomSheet>
      )}

      {/* Import Modal */}
      {showImport && (
        <BottomSheet label="Import plan" onClose={() => setShowImport(false)} dismissOnBackdrop={!importJson.trim()}>
          <div className="flex items-center justify-between px-5 pt-5 pb-3">
            <h2 className="text-base font-semibold text-[#f5f5f0]">Import Plan</h2>
            <SheetCloseButton onClose={() => setShowImport(false)} />
          </div>
          <label htmlFor="import-json" className="block text-xs text-[#949494] px-5 pb-3">
            Paste the JSON block from Claude's response below.
          </label>
          <div className="flex-1 px-4 overflow-y-auto">
            <textarea
              id="import-json"
              aria-invalid={importError ? true : undefined}
              aria-describedby={importError ? 'import-error' : undefined}
              value={importJson}
              onChange={(e) => { setImportJson(e.target.value); setImportError(''); setImportWarnings([]) }}
              placeholder='Paste the JSON block here... (the content between ```json and ```)'
              rows={10}
              className="w-full bg-[#0a0a0a] border border-[#666666] rounded-2xl px-4 py-3 text-base text-[#f5f5f0] placeholder-[#858585] resize-y field-sizing-content min-h-24 max-h-[50svh] focus:outline-none focus:border-[#d97756] focus:ring-1 focus:ring-[#d97756] font-mono"
            />
            {/* Always in the page so a failed import is announced. */}
            <div role="alert">
              {importError && (
                <div className="mt-2 flex items-start gap-2 text-red-400 bg-red-500/10 rounded-xl p-3">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                  <p id="import-error" className="text-xs">{importError}</p>
                </div>
              )}
            </div>
            <div role="status">
              {importWarnings.length > 0 && (
                <div className="mt-2 flex items-start gap-2 text-amber-300 bg-amber-500/10 rounded-xl p-3">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                  <div className="text-xs flex flex-col gap-1">
                    {importWarnings.map((w) => <p key={w}>{w}</p>)}
                    <p>Tap Import Week again to import it like this.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="px-4 pb-edge pt-3 flex gap-3">
            <Button variant="secondary" onClick={() => setShowImport(false)} fullWidth>Cancel</Button>
            <Button onClick={handleImport} disabled={!importJson.trim()} loading={importing} fullWidth>
              Import Week
            </Button>
          </div>
        </BottomSheet>
      )}

      {/* Move-to-next-week confirmation */}
      {confirmDay && (
        <ConfirmDialog
          icon={<CalendarClock size={20} />}
          title="Plan for next week?"
          confirmLabel="Plan next week"
          onConfirm={confirmPlanNextWeek}
          onCancel={() => setConfirmDay(null)}
        >
          {confirmDay} has already passed this week. Selecting it will plan your whole week for
          next week instead.
        </ConfirmDialog>
      )}
    </div>
  )
}

const DAY_NAME: Record<DayOfWeek, string> = {
  Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday',
}

const METHOD_INFO: Record<PlanMethod, { icon: LucideIcon; title: string; text: string }> = {
  generate: { icon: Wand2, title: 'New plan from Clawde', text: 'Claude writes a fresh week from your profile and history' },
  repeat: { icon: Repeat, title: 'Repeat last week', text: 'Same sessions and weights, next week. Instant' },
  modify: { icon: PencilLine, title: 'Modify last week', text: 'Say what to change and Claude edits it' },
  convert: { icon: ClipboardPaste, title: 'Use my own plan', text: 'Paste a plan as text and Claude formats it' },
}

/** How to make this week's plan, last-used first and highlighted. */
function MethodPicker({ methods, last, selected, hasPrevious, onSelect }: {
  methods: PlanMethod[]
  last: PlanMethod | null
  selected: PlanMethod
  hasPrevious: boolean
  onSelect: (m: PlanMethod) => void
}) {
  return (
    <ChoiceGroup legend="How to plan this week" legendClassName="sr-only" className="grid grid-cols-2 gap-2">
      {methods.map((m) => {
        const { icon: Icon, title, text } = METHOD_INFO[m]
        const needsPrevious = (m === 'repeat' || m === 'modify') && !hasPrevious
        const on = selected === m
        // A choice card: a native radio, named by its title and explanation.
        return (
          <ChoiceChip
            key={m}
            name="plan-method"
            value={m}
            checked={on}
            disabled={needsPrevious}
            onChange={() => onSelect(m)}
            className={`block text-left rounded-3xl p-3.5 border transition-all has-[:disabled]:opacity-40 ${
              on
                ? 'bg-[#d97756]/12 border-[#d97756]/60 shadow-lg shadow-[#d97756]/10'
                : 'bg-[#161616] border-[#2a2a2a] hover:border-[#3a3a3a]'
            }`}
          >
            <span className="flex items-start justify-between gap-2">
              <Icon size={18} aria-hidden className={on ? 'text-[#d97756]' : 'text-[#a8a29e]'} />
              {m === last && (
                <span className="text-2xs font-semibold uppercase tracking-wide text-[#d97756] bg-[#d97756]/15 rounded-full px-2 py-0.5">Last used</span>
              )}
            </span>
            <span className="block text-sm font-semibold text-[#f5f5f0] mt-2 leading-tight">{title}</span>
            <span className="block text-xs text-[#949494] mt-1 leading-snug">{needsPrevious ? 'Needs a previous plan' : text}</span>
          </ChoiceChip>
        )
      })}
    </ChoiceGroup>
  )
}
