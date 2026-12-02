export interface AlarmRequest {
  alarmId: string
  delayMs: number
  title: string
  body: string
  url: string
}

export interface RestAlarmDeps<P> {
  now: () => number
  isHidden: () => boolean
  newId: () => string
  prepare: (endTime: number) => Promise<P | null>
  arm: (prepared: P, request: AlarmRequest) => void
  cancel: (prepared: P, alarmId: string) => void
}

export const MIN_ARM_MS = 2000

interface Rest<P> {
  alarmId: string
  endTime: number
  title: string
  body: string
  url: string
  prepared: P | null
  armed: boolean
}

export function createRestAlarmController<P>(deps: RestAlarmDeps<P>) {
  let rest: Rest<P> | null = null

  function maybeArm() {
    if (!rest || rest.armed || !rest.prepared) return
    const delayMs = rest.endTime - deps.now()
    if (delayMs < MIN_ARM_MS) return
    deps.arm(rest.prepared, { alarmId: rest.alarmId, delayMs, title: rest.title, body: rest.body, url: rest.url })
    rest.armed = true
  }

  function disarm() {
    if (!rest?.armed || !rest.prepared) return
    rest.armed = false
    if (deps.now() < rest.endTime) deps.cancel(rest.prepared, rest.alarmId)
  }

  return {
    start(endTime: number, body: string, url: string) {
      disarm()
      const current: Rest<P> = {
        alarmId: deps.newId(),
        endTime,
        title: 'Rest over',
        body,
        url,
        prepared: null,
        armed: false,
      }
      rest = current
      void deps
        .prepare(endTime)
        .catch(() => null)
        .then((prepared) => {
          if (rest !== current) return
          current.prepared = prepared
          if (deps.isHidden()) maybeArm()
        })
    },

    stop() {
      disarm()
      rest = null
    },

    hidden() {
      maybeArm()
    },

    shown() {
      disarm()
      if (rest && deps.now() >= rest.endTime) rest = null
    },

    state() {
      return rest ? { alarmId: rest.alarmId, armed: rest.armed, prepared: rest.prepared !== null } : null
    },
  }
}
