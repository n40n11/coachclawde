import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../components/shared/Button'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Mail, AlertCircle, CheckCircle, LogIn, UserPlus, KeyRound } from 'lucide-react'
import { MIN_PASSWORD_LENGTH } from '../lib/authLink'

function authErrorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === 'object') {
    const err = e as { message?: string; error_description?: string; code?: string; status?: number }
    return (
      err.message ||
      err.error_description ||
      err.code ||
      (err.status ? `Request failed (HTTP ${err.status})` : '') ||
      fallback
    )
  }
  return fallback
}

const MAGIC_LINK_ENABLED = import.meta.env.VITE_ENABLE_MAGIC_LINK === 'true'

type Mode = 'password' | 'magic-link' | 'sign-up' | 'forgot'

const SENT_COPY: Record<'magic-link' | 'sign-up' | 'forgot', [string, string]> = {
  'magic-link': ['We sent a sign-in link to ', '. Open it on this device to finish signing in.'],
  'sign-up': ['We sent a confirmation link to ', '. Open it on this device to finish creating your account.'],
  forgot: ['If ', ' has an account, we sent it a link to choose a new password. Open it on this device.'],
}

const TITLES: Record<Mode, string> = {
  password: 'Sign in',
  'magic-link': 'Sign in',
  'sign-up': 'Create an account',
  forgot: 'Reset your password',
}

const INTROS: Record<Mode, string> = {
  password: 'Sign in to sync your training across devices and generate personalised weekly plans.',
  'magic-link': 'Sign in to sync your training across devices and generate personalised weekly plans.',
  'sign-up': 'Create an account to sync your training across devices and generate personalised weekly plans.',
  forgot: "Enter your email and we'll send you a link to choose a new password.",
}

export function Login({ startMode = 'password', heading = 'Coach Clawde', intro }: { startMode?: Mode; heading?: string; intro?: string }) {
  const { user, loading, configured, signInWithPassword, signInWithEmail, signUp, sendPasswordReset, linkError, clearLinkError } = useAuth()
  const [mode, setMode] = useState<Mode>(startMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(linkError)
  const [sent, setSent] = useState<'magic-link' | 'sign-up' | 'forgot' | null>(null)
  useDocumentTitle(TITLES[mode])

  async function run(action: () => Promise<void>, fallback: string) {
    setError('')
    clearLinkError()
    setBusy(true)
    try {
      await action()
    } catch (e: unknown) {
      console.error(`[auth] ${mode} failed:`, e)
      setError(authErrorMessage(e, fallback))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    if (mode === 'password') void run(() => signInWithPassword(address, password), 'Could not sign in')
    if (mode === 'magic-link') void run(async () => { await signInWithEmail(address); setSent('magic-link') }, 'Could not send magic link')
    if (mode === 'forgot') void run(async () => { await sendPasswordReset(address); setSent('forgot') }, 'Could not send the reset link')
    if (mode === 'sign-up') {
      void run(async () => {
        if (await signUp(address, password) === 'check-inbox') setSent('sign-up')
      }, 'Could not create your account')
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    clearLinkError()
    setPassword('')
  }

  if (!configured) return <Navigate to="/" replace />

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-svh bg-[#0a0a0a]">
        <ClawdeMark size={56} idle />
        <p role="status" className="sr-only">Loading…</p>
      </div>
    )
  }

  if (user) return <Navigate to="/" replace />

  return (
    <div className="flex flex-col items-center min-h-svh bg-[#0a0a0a] px-6 pt-safe pb-edge">
      <div className="my-auto w-full max-w-sm flex flex-col items-center gap-8 py-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <ClawdeMark size={72} sweat />
          <h1 className="text-2xl font-bold text-[#f5f5f0] text-balance">{heading}</h1>
          <p className="text-sm text-[#949494] leading-relaxed">{intro && mode !== 'forgot' ? intro : INTROS[mode]}</p>
        </div>

        {sent ? (
          <div className="w-full flex flex-col items-center gap-3 bg-[#161616] border border-[#2a2a2a] rounded-2xl p-6 text-center">
            <CheckCircle size={28} className="text-emerald-500" aria-hidden />
            <h2 tabIndex={-1} autoFocus className="text-sm font-medium text-[#f5f5f0] outline-none">Check your inbox</h2>
            <p className="text-xs text-[#949494]">
              {SENT_COPY[sent][0]}<span className="text-[#a8a29e]">{email.trim()}</span>{SENT_COPY[sent][1]}
            </p>
            <Button variant="ghost" size="sm" onClick={() => setSent(null)}>Use a different email</Button>
          </div>
        ) : (
          <form className="w-full flex flex-col gap-2" onSubmit={submit} aria-label={TITLES[mode]}>
            <label htmlFor="email" className="text-xs font-medium text-[#a8a29e] px-1">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint={mode === 'password' || mode === 'sign-up' ? 'next' : 'send'}
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError('') }}
              className={inputClass}
            />

            {mode === 'password' && (
              <>
                <label htmlFor="current-password" className="text-xs font-medium text-[#a8a29e] px-1 mt-2">Password</label>
                <input
                  id="current-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  required
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError('') }}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="self-end text-xs text-[#949494] hover:text-[#a8a29e] transition-colors py-1 px-1"
                >
                  Forgot password?
                </button>
                <Button type="submit" loading={busy} disabled={!email.includes('@') || !password} fullWidth>
                  <LogIn size={16} />
                  Sign in
                </Button>
              </>
            )}

            {mode === 'sign-up' && (
              <>
                <label htmlFor="new-password" className="text-xs font-medium text-[#a8a29e] px-1 mt-2">Password</label>
                <input
                  id="new-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  enterKeyHint="go"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  aria-describedby="new-password-hint"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError('') }}
                  className={inputClass}
                />
                <p id="new-password-hint" className="text-xs text-[#949494] px-1">At least {MIN_PASSWORD_LENGTH} characters.</p>
                <Button
                  type="submit"
                  loading={busy}
                  disabled={!email.includes('@') || password.length < MIN_PASSWORD_LENGTH}
                  fullWidth
                  className="mt-2"
                >
                  <UserPlus size={16} />
                  Create account
                </Button>
              </>
            )}

            {mode === 'magic-link' && (
              <Button type="submit" loading={busy} disabled={!email.includes('@')} fullWidth className="mt-2">
                <Mail size={16} />
                Email me a sign-in link
              </Button>
            )}

            {mode === 'forgot' && (
              <Button type="submit" loading={busy} disabled={!email.includes('@')} fullWidth className="mt-2">
                <KeyRound size={16} />
                Email me a reset link
              </Button>
            )}

            <div role="alert">
              {error && (
                <div className="flex items-start gap-2 text-red-400 bg-red-500/10 rounded-xl p-3 mt-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                  <p className="text-xs">{error}</p>
                </div>
              )}
            </div>

            {MAGIC_LINK_ENABLED && (mode === 'password' || mode === 'magic-link') && (
              <button
                type="button"
                onClick={() => switchMode(mode === 'password' ? 'magic-link' : 'password')}
                className="text-xs text-[#949494] hover:text-[#a8a29e] transition-colors mt-2 py-1"
              >
                {mode === 'password' ? 'Email me a sign-in link instead' : 'Sign in with a password instead'}
              </button>
            )}

            <button
              type="button"
              onClick={() => switchMode(mode === 'password' || mode === 'magic-link' ? 'sign-up' : 'password')}
              className="text-xs text-[#949494] hover:text-[#a8a29e] transition-colors py-1"
            >
              {mode === 'password' || mode === 'magic-link' ? 'New here? Create an account' : 'Back to sign in'}
            </button>
          </form>
        )}

        <p className="text-2xs text-[#858585] text-center leading-relaxed">
          Your data is private to your account and never shared.
        </p>
      </div>
    </div>
  )
}

const inputClass =
  'w-full bg-[#1a1a1a] border border-[#666666] rounded-2xl px-4 py-3 text-base text-[#f5f5f0] placeholder-[#858585] focus:outline-none focus:border-[#d97756] focus:ring-1 focus:ring-[#d97756] transition-colors'
