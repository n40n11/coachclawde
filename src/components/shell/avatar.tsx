export function ProfileAvatar({ name, size = 40 }: { name: string | undefined; size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="grid shrink-0 place-items-center rounded-full border border-[#d97756]/20 bg-[#d97756]/15 font-bold text-[#efa78d]"
    >
      {Array.from(name?.trim() ?? '')[0]?.toLocaleUpperCase() ?? '?'}
    </span>
  )
}
