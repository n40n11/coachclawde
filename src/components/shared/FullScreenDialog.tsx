import { useRef, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { useModal } from '../../hooks/useModal'

export function FullScreenDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useModal(panel, { onEscape: onClose })
  return <FixedLayer>
    <div ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
      className="absolute inset-0 z-50 overflow-auto overscroll-contain bg-[#0a0a0a] pb-edge text-[#f5f5f0] outline-none">
      <div className="border-b border-[#292929] pt-safe">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-2">
          <button aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-xl hover:bg-[#222]"><ArrowLeft size={20} /></button>
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
      </div>
      <div className="mx-auto max-w-2xl px-5 py-6">{children}</div>
    </div>
  </FixedLayer>
}
