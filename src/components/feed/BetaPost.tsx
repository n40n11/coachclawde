import { ArrowUpRight, MessageCircle, Pin } from 'lucide-react'
import { BETA_FEEDBACK_URL } from '../../lib/betaFeedback'
import { Avatar } from '../avatar/Avatar'

export function BetaPost({ href = BETA_FEEDBACK_URL }: { href?: string }) {
  return (
    <article aria-label="Pinned post" className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 border-b border-[#252525] px-4 py-4">
      <Avatar accountId={null} size={44} className="self-start" />
      <div className="min-w-0 space-y-2.5">
        <header className="flex min-h-5 items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#f5f5f0]">Coach Clawde</h3>
          <span className="flex shrink-0 items-center gap-1 text-xs text-[#949494]">
            <Pin size={12} aria-hidden /> Pinned
          </span>
        </header>
        <p className="text-sm leading-relaxed text-[#f5f5f0]">
          {href ? 'CoachClawde is in beta. Tell us what works, what breaks and what you’d like next.' : 'CoachClawde is in beta.'}
        </p>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer"
            className="flex w-full items-center gap-2.5 rounded-xl border border-[#2b4bb0] bg-[#1e3a8a] px-3 py-2 text-[#dbeafe] focus-visible:outline-2 focus-visible:outline-[#dbeafe]">
            <MessageCircle size={17} className="shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">Join the beta testers’ WhatsApp group</span>
              <span className="block text-xs">Post feedback and ideas</span>
            </span>
            <ArrowUpRight size={16} aria-hidden className="ml-auto shrink-0" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
    </article>
  )
}
