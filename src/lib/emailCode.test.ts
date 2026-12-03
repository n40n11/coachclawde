import { describe, expect, it } from 'vitest'
import { EMAIL_CODE_LENGTH, RESEND_WAIT_SECONDS, cleanEmailCode, emailCodeError, isWholeCode, resendWait, verifyType } from './emailCode'

describe('cleanEmailCode', () => {
  it('keeps only the digits of a pasted code', () => {
    expect(cleanEmailCode(' 123 456 ')).toBe('123456')
    expect(cleanEmailCode('123-456')).toBe('123456')
  })

  it(`stops at ${EMAIL_CODE_LENGTH} digits`, () => {
    expect(cleanEmailCode('12345678')).toBe('123456')
  })
})

describe('isWholeCode', () => {
  it(`is ready to check once all ${EMAIL_CODE_LENGTH} digits are in`, () => {
    expect(isWholeCode('123456')).toBe(true)
  })

  it('waits while digits are missing', () => {
    expect(isWholeCode('12345')).toBe(false)
    expect(isWholeCode('')).toBe(false)
  })
})

describe('verifyType', () => {
  it('checks each code against the email it came in', () => {
    expect(verifyType('sign-in')).toBe('email')
    expect(verifyType('sign-up')).toBe('signup')
    expect(verifyType('reset')).toBe('recovery')
  })
})

describe('resendWait', () => {
  it(`makes the athlete wait ${RESEND_WAIT_SECONDS} seconds before sending another code`, () => {
    expect(resendWait(0, 0)).toBe(RESEND_WAIT_SECONDS)
    expect(resendWait(0, 15_200)).toBe(45)
  })

  it('lets them send another once the wait is over', () => {
    expect(resendWait(0, RESEND_WAIT_SECONDS * 1000)).toBe(0)
    expect(resendWait(0, 120_000)).toBe(0)
  })
})

describe('emailCodeError', () => {
  it('asks for a new code when the code is wrong or has expired', () => {
    expect(emailCodeError({ code: 'otp_expired', message: 'Token has expired or is invalid' }))
      .toBe("That code didn't work or has expired. Check it, or send a new one.")
  })

  it('asks the athlete to wait when they asked for codes too often', () => {
    expect(emailCodeError({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }))
      .toBe('Too many codes asked for. Wait a minute, then send a new one.')
  })

  it("passes on Supabase's own message for anything else", () => {
    expect(emailCodeError({ message: 'Network down' })).toBe('Network down')
    expect(emailCodeError(null)).toBe("That code didn't work. Send a new one and try again.")
  })
})
