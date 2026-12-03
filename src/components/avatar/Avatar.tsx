import type { HeadbandId } from '../../lib/avatarArt'
import { ClawdeFace } from './ClawdeFace'

export interface AvatarProps {
  accountId: string | null
  headband?: HeadbandId
  size?: number
  label?: string
  className?: string
}

export function Avatar({ size = 44, label, className = '' }: AvatarProps) {
  return (
    <span
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={`grid shrink-0 place-items-center  ${className}`}
      style={{ width: size, height: size }}
    >
      <ClawdeFace headband="classic" size={size} />
    </span>
  )
}
