import { useLocation } from 'react-router-dom'
import { BETA_FEEDBACK_URL } from '../../lib/betaFeedback'
import { showsBetaBanner } from '../../lib/appShell'

export function BetaBanner({ href = BETA_FEEDBACK_URL }: { href?: string }) {
  if (!href) return <p className="beta-banner">CoachClawde is in beta.</p>
  return (
    <a className="beta-banner" href={href} target="_blank" rel="noopener noreferrer">
      This is a beta test.{' '}
      <strong className="font-semibold text-white underline underline-offset-2">Join the beta testers’ WhatsApp group</strong>{' '}
      to post feedback and ideas.
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

export function BetaBannerSlot() {
  const { pathname } = useLocation()
  return showsBetaBanner(pathname) ? <BetaBanner /> : null
}
