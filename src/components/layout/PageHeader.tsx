import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useRef, type ReactNode } from 'react'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { setBackAction } from '../../lib/backGesture'

interface PageHeaderProps {
  title: string
  titleContent?: ReactNode
  subtitle?: string
  backTo?: string
  onBack?: () => void
  right?: ReactNode
  below?: ReactNode
}

export function PageHeader({ title, titleContent, subtitle, backTo, onBack, right, below }: PageHeaderProps) {
  const navigate = useNavigate()
  const showBack = onBack || backTo
  useDocumentTitle(title)
  const back = () => (onBack ? onBack() : navigate(backTo!))
  const backRef = useRef(back)
  useEffect(() => { backRef.current = back })
  useEffect(() => (showBack ? setBackAction(() => backRef.current()) : undefined), [showBack])

  return (
    <header className="sticky top-(--shell-top) bg-[#0a0a0a]/95 backdrop-blur-xl z-40 border-b border-[#1a1a1a]">
      <div className="flex items-center gap-3 px-4 pt-safe @3xl/app:pt-2 pb-2">
        {showBack && (
          <button
            type="button"
            onClick={back}
            aria-label="Back"
            className="relative hit-target w-9 h-9 flex items-center justify-center rounded-2xl bg-[#1a1a1a] text-[#a8a29e] hover:text-[#f5f5f0] transition-colors shrink-0"
          >
            <ArrowLeft size="1.125em" aria-hidden />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-semibold text-[#f5f5f0] leading-tight truncate">{titleContent ?? title}</h1>
          {subtitle && <p className="text-xs text-[#949494] mt-0.5">{subtitle}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      {below}
    </header>
  )
}

export function HeaderIconLink({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="relative hit-target w-9 h-9 flex items-center justify-center rounded-2xl bg-[#1a1a1a] text-[#949494] hover:text-[#f5f5f0] transition-colors"
    >
      {children}
    </Link>
  )
}
