export function TimerRing({ elapsed, className, strokeWidth }: { elapsed: number; className: string; strokeWidth: number }) {
  const r = 50 - strokeWidth / 2
  const circumference = 2 * Math.PI * r
  return (
    <svg className={`${className} -rotate-90`} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#1f1f1f" strokeWidth={strokeWidth} />
      <circle
        cx="50" cy="50" r={r}
        fill="none"
        stroke="#d97756"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * elapsed}
        className="transition-[stroke-dashoffset] duration-200 ease-linear"
      />
    </svg>
  )
}
