import { useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { useModal } from '../../hooks/useModal'

export function BottomSheet({
  label, onClose, children, dismissOnBackdrop = true,
}: {
  label: string
  onClose: () => void
  children: ReactNode
  dismissOnBackdrop?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  useModal(panel, { onEscape: onClose })
  return (
    <FixedLayer>
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm z-50 flex flex-col pb-(--kb)"
        onClick={dismissOnBackdrop ? onClose : undefined}
      >
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className="sheet-panel outline-none mt-auto w-full max-w-md md:max-w-lg mx-auto bg-[#111] rounded-t-3xl border-t border-[#2a2a2a] flex flex-col slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </FixedLayer>
  )
}

export function SheetCloseButton({ onClose, label = 'Close' }: { onClose: () => void; label?: string }) {
  return (
    <button
      onClick={onClose}
      aria-label={label}
      className="w-11 h-11 -mr-2 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-[#949494] hover:text-[#f5f5f0] hover:bg-[#1a1a1a] transition-colors"
    >
      <X size="1.25em" aria-hidden />
    </button>
  )
}
