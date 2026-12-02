import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../components/shared/Button'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { Mail, AlertCircle, CheckCircle, LogIn } from 'lucide-react'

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

export function Login() {
  const { user, loading, configured, signInWithPassword, signInWithEmail } = useAuth()
  const [mode, setMode] = useState<'password' | 'magic-link'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  useDocumentTitle('Sign in')

  async function handlePassword() {
    setError('')
    setBusy(true)
    try {
      await signInWithPassword(email.trim(), password)
    } catch (e: unknown) {
      console.error('[auth] password sign-in failed:', e)
      setError(authErrorMessage(e, 'Could not sign in'))
    } finally {
      setBusy(false)
    }
  }

  async function handleMagicLink() {
    setError('')
    setBusy(true)
    try {
      await signInWithEmail(email.trim())
      setSent(true)
    } catch (e: unknown) {
      console.error('[auth] magic-link send failed:', e)
      setError(authErrorMessage(e, 'Could not send magic link'))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    void (mode === 'password' ? handlePassword() : handleMagicLink())
  }

  function switchMode(next: 'password' | 'magic-link') {
    setMode(next)
    setError('')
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
          <h1 className="text-2xl font-bold text-[#f5f5f0]">Coach Clawde</h1>
          <p className="text-sm text-[#949494] leading-relaxed">
            Sign in to sync your training across devices and generate personalised weekly plans.
          </p>
        </div>

        {sent ? (
          <div className="w-full flex flex-col items-center gap-3 bg-[#161616] border border-[#2a2a2a] rounded-2xl p-6 text-center">
            <CheckCircle size={28} className="text-emerald-500" aria-hidden />
            <h2 tabIndex={-1} autoFocus className="text-sm font-medium text-[#f5f5f0] outline-none">Check your inbox</h2>
            <p className="text-xs text-[#949494]">
              We sent a sign-in link to <span className="text-[#a8a29e]">{email.trim()}</span>. Open it on this device to finish signing in.
            </p>
            <Button variant="ghost" size="sm" onClick={() => setSent(false)}>Use a different email</Button>
          </div>
        ) : (
          <form className="w-full flex flex-col gap-2" onSubmit={submit} aria-label="Sign in">
            <label htmlFor="email" className="text-xs font-medium text-[#a8a29e] px-1">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint={mode === 'password' ? 'next' : 'send'}
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError('') }}
              className={inputClass}
            />

            {mode === 'password' ? (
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
                <Button
                  type="submit"
                  loading={busy}
                  disabled={!email.includes('@') || !password}
                  fullWidth
                  className="mt-2"
                >
                  <LogIn size={16} />
                  Sign in
                </Button>
              </>
            ) : (
              <Button
                type="submit"
                loading={busy}
                disabled={!email.includes('@')}
                fullWidth
                className="mt-2"
              >
                <Mail size={16} />
                Email me a sign-in link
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

            {MAGIC_LINK_ENABLED && (
              <button
                type="button"
                onClick={() => switchMode(mode === 'password' ? 'magic-link' : 'password')}
                className="text-xs text-[#949494] hover:text-[#a8a29e] transition-colors mt-2 py-1"
              >
                {mode === 'password' ? 'Email me a sign-in link instead' : 'Sign in with a password instead'}
              </button>
            )}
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
