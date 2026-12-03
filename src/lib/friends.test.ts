import { describe, expect, it, vi } from 'vitest'
import {
  clearPendingJoin, finishPendingJoin, friendLinkCode, INVITE_TEXT, InvalidFriendLink, inviteShare, inviteUrl, joinHeading,
  readJoinCode, readPendingJoin, savePendingJoin, shareInvite,
} from './friends'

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

describe('loading the invite link', () => {
  it('reads an existing invite link without writing to the database', async () => {
    const create = vi.fn(async () => {})
    expect(await friendLinkCode({ read: async () => code, create })).toBe(code)
    expect(create).not.toHaveBeenCalled()
  })

  it('creates a link only when the athlete has none yet', async () => {
    let saved: string | null = null
    const create = vi.fn(async () => { saved = code })
    expect(await friendLinkCode({ read: async () => saved, create })).toBe(code)
    expect(create).toHaveBeenCalledTimes(1)
  })
})

describe('sharing an invite link', () => {
  const url = `https://example.com/join/${code}`

  it('asks friends to join with the link', () => {
    expect(inviteShare(url)).toEqual({ title: 'Coach Clawde', text: INVITE_TEXT, url })
  })

  it('opens the share sheet when the device has one', async () => {
    const share = vi.fn(async () => {})
    expect(await shareInvite(inviteShare(url), { share })).toBe('shared')
    expect(share).toHaveBeenCalledWith(inviteShare(url))
  })

  it('treats closing the share sheet as cancelled, not a failure', async () => {
    const share = vi.fn(async () => { throw new DOMException('closed', 'AbortError') })
    const writeText = vi.fn(async () => {})
    expect(await shareInvite(inviteShare(url), { share, clipboard: { writeText } })).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('copies the message and link when sharing is unavailable or refused', async () => {
    const writeText = vi.fn(async () => {})
    expect(await shareInvite(inviteShare(url), { clipboard: { writeText } })).toBe('copied')
    const share = vi.fn(async () => { throw new DOMException('no gesture', 'NotAllowedError') })
    expect(await shareInvite(inviteShare(url), { share, clipboard: { writeText } })).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(`${INVITE_TEXT} ${url}`)
  })

  it('reports a failure when neither sharing nor copying works', async () => {
    const writeText = vi.fn(async () => { throw new Error('denied') })
    expect(await shareInvite(inviteShare(url), { clipboard: { writeText } })).toBe('failed')
    expect(await shareInvite(inviteShare(url), {})).toBe('failed')
  })
})

it('greets someone opening a join link by their friend\'s name', () => {
  expect(joinHeading('Bob')).toBe('Join Bob on Coach Clawde')
  expect(joinHeading(null)).toBe('Join your friend on Coach Clawde')
})

describe('finishing a saved join after sign-in', () => {
  function setup(accept: (code: string) => Promise<{ id: string; name: string }>, saved: string | null = code) {
    const clear = vi.fn()
    return { clear, run: () => finishPendingJoin({ read: () => saved, accept, clear }) }
  }

  it('does nothing without a saved join', async () => {
    const accept = vi.fn(async () => ({ id: 'b', name: 'Bob' }))
    expect(await setup(accept, null).run()).toBeNull()
    expect(accept).not.toHaveBeenCalled()
  })

  it('befriends the link owner and forgets the join', async () => {
    const { clear, run } = setup(async () => ({ id: 'b', name: 'Bob' }))
    expect(await run()).toEqual({ joined: 'Bob' })
    expect(clear).toHaveBeenCalledWith(code)
  })

  it('forgets a join whose link was reset or is the athlete\'s own', async () => {
    const { clear, run } = setup(async () => { throw new InvalidFriendLink() })
    expect(await run()).toEqual({ invalid: true })
    expect(clear).toHaveBeenCalledWith(code)
  })

  it('keeps the join to try again after a network error', async () => {
    const { clear, run } = setup(async () => { throw new Error('offline') })
    expect(await run()).toBeNull()
    expect(clear).not.toHaveBeenCalled()
  })
})
