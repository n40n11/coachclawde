import type { HeadbandId } from '../../lib/avatarArt'
import { useHeadband } from '../../hooks/useHeadband'
import { ClawdeFace } from './ClawdeFace'

export interface AvatarProps {
  accountId: string | null
  headband?: HeadbandId
  size?: number
  label?: string
  className?: string
}

export function Avatar({ accountId, headband, size = 44, label, className = '' }: AvatarProps) {
  const stored = useHeadband(headband ? null : accountId)
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border border-[#d97756]/20 bg-[#d97756]/15 ${className}`}
      style={{ width: size, height: size }}
    >
      <ClawdeFace headband={headband ?? stored} size={Math.round(size * 0.78)} />
    </span>
  )
}
