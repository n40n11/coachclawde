import { isAppleMobile } from './homeScreen'

type Nav = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & { vendor?: string }

export function silentNotificationsGuaranteed(nav: Nav, notificationHasSilent: boolean): boolean {
  if (!notificationHasSilent) return false
  if (isAppleMobile(nav)) return false
  if (/Apple/.test(nav.vendor ?? '')) return false
  return true
}

export function timerAlertsAllowed(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !('Notification' in window)) return false
  return silentNotificationsGuaranteed(navigator, 'silent' in Notification.prototype)
}
