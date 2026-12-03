import { useCallback, useSyncExternalStore } from 'react'

export function useWideLayout(minWidth: 48 | 64 = 48): boolean {
  const query = `(min-width: ${minWidth}rem)`
  const subscribe = useCallback((onChange: () => void) => {
    const list = window.matchMedia(query)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}
