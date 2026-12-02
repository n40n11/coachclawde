import type { ChangeEvent } from 'react'

export function Switch({
  checked, onChange, labelledBy, describedBy, busy,
}: {
  checked: boolean
  onChange: (on: boolean) => void
  labelledBy: string
  describedBy?: string
  busy?: boolean
}) {
  const extra = { switch: '' } as Record<string, string>
  return (
    <label className="shrink-0 flex items-center p-2 -m-2 cursor-pointer">
      <input
        type="checkbox"
        role="switch"
        {...extra}
        checked={checked}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-disabled={busy || undefined}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          if (!busy) onChange(e.target.checked)
        }}
        className={`switch ${busy ? 'opacity-50' : ''}`}
      />
    </label>
  )
}
