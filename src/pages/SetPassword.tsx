import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Button } from '../components/shared/Button'
import { ClawdeMark } from '../components/shared/ClawdeMark'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { MIN_PASSWORD_LENGTH, newPasswordProblem } from '../lib/authLink'
import { AlertCircle, KeyRound } from 'lucide-react'

export function SetPassword() {
  const { user, settingPassword, updatePassword, skipSettingPassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useDocumentTitle('Choose a new password')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const problem = newPasswordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setBusy(true)
    try {
      await updatePassword(password)
    } catch (err: unknown) {
      console.error('[auth] set password failed:', err)
      setError(err instanceof Error && err.message ? err.message : 'Could not save your new password')
    } finally {
      setBusy(false)
    }
  }

  const invited = settingPassword === 'invite'

  return (
    <div className="flex flex-col items-center min-h-svh bg-[#0a0a0a] px-6 pt-safe pb-edge">
      <div className="my-auto w-full max-w-sm flex flex-col items-center gap-8 py-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <ClawdeMark size={72} sweat />
          <h1 className="text-2xl font-bold text-[#f5f5f0]">{invited ? 'Choose a password' : 'Choose a new password'}</h1>
          <p className="text-sm text-[#949494] leading-relaxed">
            {invited ? 'Welcome to Coach Clawde. ' : ''}
            You&rsquo;ll use it to sign in as <span className="text-[#a8a29e]">{user?.email}</span>.
          </p>
        </div>

        <form className="w-full flex flex-col gap-2" onSubmit={submit} aria-label="Choose a new password" noValidate>
          <input type="email" name="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />

          <label htmlFor="new-password" className="text-xs font-medium text-[#a8a29e] px-1">New password</label>
          <input
            id="new-password"
            name="new-password"
            type="password"
            autoComplete="new-password"
            enterKeyHint="next"
            required
            aria-describedby="new-password-hint"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError('') }}
            className={inputClass}
          />
          <p id="new-password-hint" className="text-xs text-[#949494] px-1">At least {MIN_PASSWORD_LENGTH} characters.</p>

          <label htmlFor="confirm-password" className="text-xs font-medium text-[#a8a29e] px-1 mt-2">Type it again</label>
          <input
            id="confirm-password"
            name="confirm-password"
            type="password"
            autoComplete="new-password"
            enterKeyHint="done"
            required
            value={confirm}
            onChange={(e) => { setConfirm(e.target.value); setError('') }}
            className={inputClass}
          />

          <Button type="submit" loading={busy} disabled={!password || !confirm} fullWidth className="mt-2">
            <KeyRound size={16} />
            Save password
          </Button>

          <div role="alert">
            {error && (
              <div className="flex items-start gap-2 text-red-400 bg-red-500/10 rounded-xl p-3 mt-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                <p className="text-xs">{error}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={skipSettingPassword}
            className="text-xs text-[#949494] hover:text-[#a8a29e] transition-colors mt-2 py-1"
          >
            Not now
          </button>
        </form>
      </div>
    </div>
  )
}

const inputClass =
  'w-full bg-[#1a1a1a] border border-[#666666] rounded-2xl px-4 py-3 text-base text-[#f5f5f0] placeholder-[#858585] focus:outline-none focus:border-[#d97756] focus:ring-1 focus:ring-[#d97756] transition-colors'
