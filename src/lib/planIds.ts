import type { LoggedSession, WeekPlan } from '../types'


const SEP = '--'

export function isWeekScoped(id: string, weekStartDate: string): boolean {
  return id.endsWith(`${SEP}${weekStartDate}`) || new RegExp(`${SEP}${weekStartDate}-\\d+$`).test(id)
}

export function unscopeSessionId(id: string, weekStartDate: string): string {
  return id.replace(new RegExp(`${SEP}${weekStartDate}(-\\d+)?$`), '')
}

export function scopeSessionIds(plan: WeekPlan): WeekPlan {
  const seen = new Set<string>()
  let changed = false
  const sessions = plan.sessions.map((s) => {
    let id = isWeekScoped(s.id, plan.weekStartDate) ? s.id : `${s.id}${SEP}${plan.weekStartDate}`
    if (seen.has(id)) {
      let n = 2
      while (seen.has(`${id}-${n}`)) n++
      id = `${id}-${n}`
    }
    seen.add(id)
    if (id === s.id) return s
    changed = true
    return { ...s, id }
  })
  return changed ? { ...plan, sessions } : plan
}

export function scopePlansAndLogs(
  plans: WeekPlan[],
  logs: LoggedSession[],
): { plans: WeekPlan[]; logs: LoggedSession[] } {
  const byPlan = new Map<string, string>()
  const byDate = new Map<string, string>()
  const out = plans.map((plan) => {
    const scoped = scopeSessionIds(plan)
    plan.sessions.forEach((s, i) => {
      const next = scoped.sessions[i].id
      if (next === s.id) return
      byPlan.set(`${plan.id}|${s.id}`, next)
      if (!byDate.has(`${s.id}|${s.date}`)) byDate.set(`${s.id}|${s.date}`, next)
    })
    return scoped
  })
  if (!byPlan.size) return { plans: out, logs }
  let changed = false
  const relinked = logs.map((log) => {
    const next = byPlan.get(`${log.weekPlanId}|${log.plannedSessionId}`) ?? byDate.get(`${log.plannedSessionId}|${log.date}`)
    if (!next) return log
    changed = true
    return { ...log, plannedSessionId: next }
  })
  return { plans: out, logs: changed ? relinked : logs }
}
