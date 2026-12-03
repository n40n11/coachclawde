import { expect, it } from 'vitest'
import { clearPendingJoin, inviteUrl, readJoinCode, readPendingJoin, savePendingJoin } from './friends'

const code = '9f4819cf-379b-4b0a-a37c-949fd47b8d02'
const newer = 'c8e36588-efce-4c74-ab54-b8b90387609d'

it('builds a route that recognises only valid join links', () => {
  expect(inviteUrl('https://example.com/', code)).toBe(`https://example.com/join/${code}`)
  expect(readJoinCode(`/join/${code.toUpperCase()}/`)).toBe(code)
  expect(readJoinCode('/join/not-a-code')).toBeNull()
  expect(readJoinCode(`/join/${code}/extra`)).toBeNull()
  expect(readJoinCode(`/athlete/${code}`)).toBeNull()
})

it('keeps a newer pending invite when an earlier join finishes', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
  expect(readPendingJoin(storage)).toBeNull()
  savePendingJoin(code, storage)
  expect(readPendingJoin(storage)).toBe(code)
  savePendingJoin(newer, storage)
  savePendingJoin('invalid', storage)
  clearPendingJoin(code, storage)
  expect(readPendingJoin(storage)).toBe(newer)
  clearPendingJoin(newer, storage)
  expect(readPendingJoin(storage)).toBeNull()
})
