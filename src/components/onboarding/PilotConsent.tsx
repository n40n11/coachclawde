export const PILOT_STUDY_TEXT = 'Coach Clawde is in a pilot study. It records when you finish onboarding, copy or import a plan, and complete a workout, under a random ID instead of your name or email. Never your workouts, weights or health answers.'

export function PilotConsent({ checked, onChange, tried }: { checked: boolean; onChange: (on: boolean) => void; tried: boolean }) {
  return (
    <div className="mt-6 rounded-2xl bg-[#161616] border border-[#2a2a2a] p-3.5">
      <p id="pilot-consent-desc" className="text-xs text-[#a8a29e] leading-relaxed">{PILOT_STUDY_TEXT}</p>
      <label className="mt-3 flex items-start gap-3 text-sm text-[#f5f5f0]">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby="pilot-consent-desc"
          aria-required="true"
          className="mt-0.5 w-5 h-5 accent-[#d97756] shrink-0"
        />
        <span>I agree to take part in the pilot study <span aria-hidden>*</span><span className="sr-only">(required)</span></span>
      </label>
      {tried && !checked && <p role="alert" className="text-xs text-red-400 mt-2">Tick this to use Coach Clawde during the pilot.</p>}
    </div>
  )
}
