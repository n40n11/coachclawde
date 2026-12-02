import { describe, expect, it } from 'vitest'
import { MIN_PASSWORD_LENGTH, newPasswordProblem, readAuthLink, signUpOutcome } from './authLink'

const tokens = 'access_token=abc&expires_at=1&expires_in=3600&refresh_token=def&token_type=bearer'

describe('readAuthLink', () => {
  it('asks for a new password after a password reset link', () => {
    expect(readAuthLink(`#${tokens}&type=recovery`)).toEqual({ kind: 'set-password', reason: 'recovery' })
  })

  it('asks an invited athlete to choose a password', () => {
    expect(readAuthLink(`#${tokens}&type=invite`)).toEqual({ kind: 'set-password', reason: 'invite' })
  })

  it('lets sign-in, sign-up and email-change links straight through', () => {
    expect(readAuthLink(`#${tokens}&type=magiclink`)).toBeNull()
    expect(readAuthLink(`#${tokens}&type=signup`)).toBeNull()
    expect(readAuthLink(`#${tokens}&type=email_change`)).toBeNull()
    expect(readAuthLink('')).toBeNull()
    expect(readAuthLink('#main')).toBeNull()
  })

  it('explains an expired or already used link', () => {
    const link = readAuthLink('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')
    expect(link).toEqual({
      kind: 'error',
      message: 'That email link has expired or was already used. Sign in, or ask for a new link.',
    })
  })

  it("passes on Supabase's own description for other link errors", () => {
    const link = readAuthLink('#error=server_error&error_code=unexpected_failure&error_description=Something+went+wrong')
    expect(link).toEqual({ kind: 'error', message: 'Something went wrong' })
  })
})

describe('newPasswordProblem', () => {
  it(`asks for at least ${MIN_PASSWORD_LENGTH} characters`, () => {
    expect(newPasswordProblem('short', 'short')).toBe(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  })

  it("says when the two passwords don't match", () => {
    expect(newPasswordProblem('long enough', 'long enougH')).toBe("The passwords don't match.")
  })

  it('accepts a long enough password typed the same twice', () => {
    expect(newPasswordProblem('long enough', 'long enough')).toBeNull()
  })
})

describe('signUpOutcome', () => {
  it('asks the athlete to check their inbox when Supabase wants the email confirmed', () => {
    expect(signUpOutcome(false)).toBe('check-inbox')
  })

  it('goes straight in when Supabase signs the new athlete in', () => {
    expect(signUpOutcome(true)).toBe('signed-in')
  })
})
