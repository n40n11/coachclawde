import { describe, expect, it } from 'vitest'
import { needsPilotConsent } from './pilotConsent'

describe('pilot consent', () => {
  it('asks a signed-up athlete who has not joined the pilot to consent before using the app', () => {
    expect(needsPilotConsent({}, true)).toBe(true)
  })

  it('lets an athlete who joined the pilot straight in', () => {
    expect(needsPilotConsent({ pilotParticipantId: 'b6f1c1de-0000-4000-8000-000000000001' }, true)).toBe(false)
  })

  it('never asks in local or demo mode, where nothing is recorded', () => {
    expect(needsPilotConsent({}, false)).toBe(false)
  })
})
