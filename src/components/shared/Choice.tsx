import type { ReactNode } from 'react'

export function ChoiceGroup({
  legend, legendClassName = 'block text-xs font-medium text-[#a8a29e] mb-2', className, children,
}: {
  legend: ReactNode
  legendClassName?: string
  className?: string
  children: ReactNode
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={legendClassName}>{legend}</legend>
      <div className={className}>{children}</div>
    </fieldset>
  )
}

export function ChoiceChip({
  type = 'radio', name, value, checked, onChange, disabled, className = '', children,
}: {
  type?: 'radio' | 'checkbox'
  name: string
  value: string
  checked: boolean
  onChange: () => void
  disabled?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <label
      className={`relative cursor-pointer select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#d97756] has-[:disabled]:cursor-not-allowed ${className}`}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="sr-only"
      />
      {children}
    </label>
  )
}
