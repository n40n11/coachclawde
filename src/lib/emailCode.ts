export type CodeFlow = 'sign-in' | 'sign-up' | 'reset'

export const EMAIL_CODE_LENGTH = 8
export const RESEND_WAIT_SECONDS = 60

export function cleanEmailCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH)
}

export function isWholeCode(code: string): boolean {
  return code.length === EMAIL_CODE_LENGTH && /^\d+$/.test(code)
}

const VERIFY_TYPES: Record<CodeFlow, 'email' | 'signup' | 'recovery'> = {
  'sign-in': 'email',
  'sign-up': 'signup',
  reset: 'recovery',
}

export function verifyType(flow: CodeFlow): 'email' | 'signup' | 'recovery' {
  return VERIFY_TYPES[flow]
}

export function resendWait(sentAt: number, now: number): number {
  return Math.max(0, Math.ceil(RESEND_WAIT_SECONDS - (now - sentAt) / 1000))
}

export function emailCodeError(e: unknown): string {
  const err = (e && typeof e === 'object' ? e : {}) as { code?: string; message?: string }
  if (err.code === 'otp_expired') return "That code didn't work or has expired. Check it, or send a new one."
  if (err.code === 'over_email_send_rate_limit') return 'Too many codes asked for. Wait a minute, then send a new one.'
  return err.message || "That code didn't work. Send a new one and try again."
}
