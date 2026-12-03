import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle, KeyRound, LogIn, UserPlus } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { Button } from '../shared/Button'
import { EMAIL_CODE_LENGTH, cleanEmailCode, emailCodeError, isWholeCode, resendWait, type CodeFlow } from '../../lib/emailCode'

const SENT_COPY: Record<CodeFlow, [string, string]> = {
  'sign-in': [`We sent a ${EMAIL_CODE_LENGTH}-digit sign-in code to `, '.'],
  'sign-up': [`We sent a ${EMAIL_CODE_LENGTH}-digit code to `, ' to confirm your email.'],
  reset: ['If ', ` has an account, we sent it a ${EMAIL_CODE_LENGTH}-digit code to choose a new password.`],
}

const SUBMIT = {
  'sign-in': { label: 'Sign in', Icon: LogIn },
  'sign-up': { label: 'Confirm email', Icon: UserPlus },
  reset: { label: 'Choose a new password', Icon: KeyRound },
} satisfies Record<CodeFlow, { label: string; Icon: typeof LogIn }>

export function EmailCodeForm({ email, flow, onBack }: { email: string; flow: CodeFlow; onBack: () => void }) {
  const { verifyEmailCode, resendEmailCode } = useAuth()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sentAt, setSentAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const wait = resendWait(sentAt, now)

  useEffect(() => {
    if (wait === 0) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [wait])

  async function verify(value: string) {
    if (busy || !isWholeCode(value)) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await verifyEmailCode(email, value, flow)
    } catch (e: unknown) {
      console.error(`[auth] ${flow} code failed:`, e)
      setError(emailCodeError(e))
      setBusy(false)
    }
  }

  async function resend() {
    if (busy || wait > 0) return
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await resendEmailCode(email, flow)
      setCode('')
      setSentAt(Date.now())
      setNow(Date.now())
      setNotice('New code sent. Use the newest email.')
    } catch (e: unknown) {
      console.error(`[auth] ${flow} resend failed:`, e)
      setError(emailCodeError(e))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void verify(code)
  }

  const { label, Icon } = SUBMIT[flow]

  return (
    <form
      className="w-full flex flex-col items-center gap-3 bg-[#161616] border border-[#2a2a2a] rounded-2xl p-6 text-center"
      onSubmit={submit}
      aria-label="Enter your code"
    >
      <CheckCircle size={28} className="text-emerald-500" aria-hidden />
      <h2 className="text-sm font-medium text-[#f5f5f0]">Check your inbox</h2>
      <p className="text-xs text-[#949494]">
        {SENT_COPY[flow][0]}<span className="text-[#a8a29e]">{email}</span>{SENT_COPY[flow][1]}
      </p>
      <label htmlFor="email-code" className="self-start text-xs font-medium text-[#a8a29e] px-1 mt-2">Code</label>
      <input
        id="email-code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        enterKeyHint="go"
        autoFocus
        required
        maxLength={EMAIL_CODE_LENGTH + 4}
        value={code}
        onChange={(e) => {
          const next = cleanEmailCode(e.target.value)
          setCode(next)
          setError('')
          if (isWholeCode(next)) void verify(next)
        }}
        className="w-full bg-[#1a1a1a] border border-[#666666] rounded-2xl px-4 py-3 text-base text-center tracking-[0.5em] tabular-nums text-[#f5f5f0] focus:outline-none focus:border-[#d97756] focus:ring-1 focus:ring-[#d97756] transition-colors"
      />
      <Button type="submit" loading={busy} disabled={!isWholeCode(code)} fullWidth>
        <Icon size={16} />
        {label}
      </Button>

      <div role="alert" className="w-full">
        {error && (
          <div className="flex items-start gap-2 text-left text-red-400 bg-red-500/10 rounded-xl p-3">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
            <p className="text-xs">{error}</p>
          </div>
        )}
      </div>
      <p role="status" className="text-xs text-[#949494]">{notice}</p>

      <Button type="button" variant="ghost" size="sm" disabled={wait > 0} onClick={() => void resend()}>
        {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onBack}>Use a different email</Button>
    </form>
  )
}
