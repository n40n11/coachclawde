const IPHONE_CORNER_RADIUS: Record<string, number> = {
  '375x812': 39,
  '414x896': 41.5,
  '390x844': 47.33,
  '428x926': 53.33,
  '393x852': 55,
  '430x932': 55,
  '402x874': 62,
  '440x956': 62,
  '420x912': 62,
}

export interface DeviceShape {
  standalone: boolean
  appHeight?: number
  viewportGap?: number
  screenRadius?: number
}

let current: DeviceShape = { standalone: false }

export function getDeviceShape(): DeviceShape {
  return current
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function apply() {
  const root = document.documentElement
  const standalone = isStandalone()
  const iPhone = /iPhone/.test(navigator.userAgent)
  root.toggleAttribute('data-standalone', standalone)

  if (!standalone || !iPhone) {
    root.style.removeProperty('--app-h')
    root.style.removeProperty('--viewport-gap')
    root.style.removeProperty('--screen-radius')
    root.removeAttribute('data-screen-radius')
    current = { standalone }
    return
  }

  const short = Math.min(screen.width, screen.height)
  const long = Math.max(screen.width, screen.height)
  const landscape = window.innerWidth > short + 1
  const appHeight = landscape ? short : long
  const viewportGap = root.hasAttribute('data-keyboard')
    ? current.viewportGap ?? 0
    : Math.max(0, appHeight - window.innerHeight)
  root.style.setProperty('--app-h', `${appHeight}px`)
  root.style.setProperty('--viewport-gap', `${viewportGap}px`)

  const screenRadius = IPHONE_CORNER_RADIUS[`${short}x${long}`]
  if (screenRadius) {
    root.style.setProperty('--screen-radius', `${screenRadius}px`)
    root.setAttribute('data-screen-radius', '')
  } else {
    root.style.removeProperty('--screen-radius')
    root.removeAttribute('data-screen-radius')
  }
  current = { standalone, appHeight, viewportGap, screenRadius }
}

export function watchDeviceShape() {
  apply()
  requestAnimationFrame(() => requestAnimationFrame(apply))
  window.addEventListener('load', apply)
  window.addEventListener('resize', apply)
  window.addEventListener('orientationchange', apply)
}
