import { useLayoutEffect, useRef } from 'react'
import { Timer } from 'lucide-react'
import { FixedLayer } from '../layout/FixedLayer'
import { hasFixture } from './fixtures'
import { HIDDEN, publishFixture } from './dockState'

export function WorkoutDockSlot() {
  return hasFixture('dock') ? <FixtureDock /> : null
}

function FixtureDock() {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const measure = () => publishFixture({ visible: true, height: el.offsetHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
      publishFixture(HIDDEN)
    }
  }, [])
  return (
    <FixedLayer>
      <div ref={bar} className="absolute inset-x-0 bottom-0 pointer-events-auto border-t border-[#2a2a2a] bg-[#161616] pb-(--safe-bottom)">
        <div className="mx-auto flex h-14 max-w-md items-center gap-3 px-4 text-sm text-[#f5f5f0]">
          <Timer size={18} className="text-[#d97756]" aria-hidden />
          <span className="flex-1">Rest 1:30 · Fixture dock</span>
        </div>
      </div>
    </FixedLayer>
  )
}
