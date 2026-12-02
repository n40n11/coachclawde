export type AuthLink =
  | { kind: 'set-password'; reason: 'recovery' | 'invite' }
  | { kind: 'error'; message: string }

export const MIN_PASSWORD_LENGTH = 8

export function readAuthLink(hash: string): AuthLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error')) {
    if (params.get('error_code') === 'otp_expired') {
      return { kind: 'error', message: 'That email link has expired or was already used. Sign in, or ask for a new link.' }
    }
    return { kind: 'error', message: params.get('error_description') || "That email link didn't work. Sign in, or ask for a new link." }
  }
  if (!params.get('access_token')) return null
  const type = params.get('type')
  if (type === 'recovery' || type === 'invite') return { kind: 'set-password', reason: type }
  return null
}

export function newPasswordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (password !== confirm) return "The passwords don't match."
  return null
}

export function signUpOutcome(hasSession: boolean): 'signed-in' | 'check-inbox' {
  return hasSession ? 'signed-in' : 'check-inbox'
}
