import { useId, useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { FixedLayer } from '../layout/FixedLayer'
import { useModal } from '../../hooks/useModal'

interface ConfirmDialogProps {
  icon: ReactNode
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  icon, title, children, confirmLabel, cancelLabel = 'Cancel', danger, onConfirm, onCancel,
}: ConfirmDialogProps) {
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  useModal(panel, { onEscape: onCancel })
  return (
    <FixedLayer>
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={onCancel}>
        <div
          ref={panel}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-body`}
          tabIndex={-1}
          className="outline-none w-full max-w-sm bg-[#111] rounded-[2.5rem] border border-[#2a2a2a] p-6 flex flex-col gap-4 fade-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${danger ? 'bg-red-500/15 text-red-400' : 'bg-[#d97756]/15 text-[#d97756]'}`}>
              {icon}
            </div>
            <h2 id={`${id}-title`} className="text-base font-semibold text-[#f5f5f0]">{title}</h2>
          </div>
          <div id={`${id}-body`} className="text-sm text-[#a8a29e] leading-relaxed">{children}</div>
          <div className="flex gap-3 pt-1">
            <Button variant="secondary" onClick={onCancel} fullWidth>{cancelLabel}</Button>
            <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} fullWidth>{confirmLabel}</Button>
          </div>
        </div>
      </div>
    </FixedLayer>
  )
}
