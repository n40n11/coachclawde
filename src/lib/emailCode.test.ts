import { describe, expect, it } from 'vitest'
import { EMAIL_CODE_LENGTH, RESEND_WAIT_SECONDS, cleanEmailCode, emailCodeError, isWholeCode, resendWait, verifyType } from './emailCode'

describe('cleanEmailCode', () => {
  it('keeps only the digits of a pasted code', () => {
    expect(cleanEmailCode(' 1234 5678 ')).toBe('12345678')
    expect(cleanEmailCode('1234-5678')).toBe('12345678')
  })

  it('stops at 8 digits, the length Supabase sends', () => {
    expect(EMAIL_CODE_LENGTH).toBe(8)
    expect(cleanEmailCode('1234567890')).toBe('12345678')
  })
})

describe('isWholeCode', () => {
  it('is ready to check once all 8 digits are in', () => {
    expect(isWholeCode('12345678')).toBe(true)
  })

  it('waits while any of the 8 digits are missing', () => {
    expect(isWholeCode('123456')).toBe(false)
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
