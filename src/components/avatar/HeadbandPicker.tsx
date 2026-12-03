import { useState } from 'react'
import { HEADBANDS, type HeadbandId } from '../../lib/avatarArt'
import { useOwnAccountId, useOwnHeadband } from '../../hooks/useHeadband'
import { ChoiceChip, ChoiceGroup } from '../shared/Choice'
import { chipLook } from '../shared/chipLook'
import { Avatar } from './Avatar'

export function HeadbandPicker({ className = '' }: { className?: string }) {
  const accountId = useOwnAccountId()
  const [headband, choose] = useOwnHeadband()
  const [error, setError] = useState('')

  function pick(next: HeadbandId) {
    setError('')
    choose(next).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not save your headband colour.'))
  }

  return (
    <div className={`@container space-y-3 ${className}`}>
      <div className="flex items-center gap-3">
        <Avatar accountId={accountId} headband={headband} size={56} />
        <p className="text-sm text-[#a8a29e]">Friends see this headband on your profile, in lists and on your posts.</p>
      </div>
      <ChoiceGroup legend="Headband colour" className="grid grid-cols-2 gap-2 @min-[22rem]:grid-cols-4">
        {HEADBANDS.map((h) => (
          <ChoiceChip
            key={h.id}
            name="headband"
            value={h.id}
            checked={headband === h.id}
            onChange={() => pick(h.id)}
            className={chipLook(headband === h.id, 'flex items-center gap-2 px-3 py-2.5 rounded-2xl text-sm font-medium')}
          >
            <span aria-hidden className="size-4 shrink-0 rounded-full border border-white/30" style={{ background: `linear-gradient(${h.band} 0 35%, ${h.stripe} 35% 65%, ${h.band} 65%)` }} />
            {h.label}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      <p role="alert" className="text-sm text-[#f87171] empty:hidden">{error}</p>
    </div>
  )
}
