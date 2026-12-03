export const HOME_SCREEN_FLAG = 'home_screen_app'

export interface HomeScreenContext {
  appleMobile: boolean
  standalone: boolean
  metadata: Record<string, unknown> | undefined
}

export function isAppleMobile(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}

export function needsHomeScreenRecord(ctx: HomeScreenContext): boolean {
  return ctx.standalone && ctx.metadata?.[HOME_SCREEN_FLAG] !== true
}

export function suggestsHomeScreenApp(ctx: HomeScreenContext): boolean {
  return ctx.appleMobile && !ctx.standalone && ctx.metadata?.[HOME_SCREEN_FLAG] === true
}

export function homeScreenContext(metadata: Record<string, unknown> | undefined, standalone: boolean): HomeScreenContext {
  return { appleMobile: isAppleMobile(navigator), standalone, metadata }
}
