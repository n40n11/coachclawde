import { describe, expect, it } from 'vitest'
import { silentNotificationsGuaranteed } from './timerSilence'

const android = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36', platform: 'Linux armv81', maxTouchPoints: 5, vendor: 'Google Inc.' }
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5, vendor: 'Apple Computer, Inc.' }
const ipadDesktopMode = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5, vendor: 'Apple Computer, Inc.' }
const macSafari = { ...ipadDesktopMode, maxTouchPoints: 0 }
const firefox = { userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0', platform: 'Linux armv81', maxTouchPoints: 5, vendor: '' }

describe('silent timer notifications', () => {
  it('allows rest notifications where the browser honours a silent notification', () => {
    expect(silentNotificationsGuaranteed(android, true)).toBe(true)
  })

  it('suppresses them on iPhone and iPad, which play the notification sound regardless', () => {
    expect(silentNotificationsGuaranteed(iphone, true)).toBe(false)
    expect(silentNotificationsGuaranteed(ipadDesktopMode, true)).toBe(false)
    expect(silentNotificationsGuaranteed(macSafari, true)).toBe(false)
  })

  it('suppresses them where the browser has no silent option', () => {
    expect(silentNotificationsGuaranteed(firefox, false)).toBe(false)
  })
})
