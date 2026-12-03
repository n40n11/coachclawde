import { useEffect, useState } from 'react'
import { changeUsername, ownUsername } from '../../lib/friends'
import { Button } from '../shared/Button'

export function UsernameSetting({ userId }: { userId: string }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    void ownUsername(userId).then(name => { if (active) setValue(name) },
      () => { if (active) setNotice('Could not load your username.') }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [userId])
  async function save() {
    setBusy(true)
    try {
      await changeUsername(userId, value)
      setNotice('Username saved.')
    } catch (err) { setNotice(err instanceof Error ? err.message : 'Could not save your username.') }
    finally { setBusy(false) }
  }
  return <form className="mb-4 space-y-2" onSubmit={e => { e.preventDefault(); void save() }}>
    <label className="grid gap-1 text-sm">Username
      <input value={value} onChange={e => { setValue(e.target.value.toLowerCase()); setNotice('') }}
        disabled={busy} required pattern="[a-z0-9_]{3,24}" maxLength={24} autoCapitalize="none" spellCheck={false}
        aria-describedby="username-format" className="rounded-xl border border-[#333] bg-[#161616] px-3 py-2.5" />
    </label>
    <p id="username-format" className="text-xs text-[#a8a29e]">People can find you by this name. Use 3–24 letters, numbers or underscores.</p>
    <Button size="sm" variant="secondary" disabled={busy}>Save username</Button>
    <p role="status" className="text-sm empty:hidden">{notice}</p>
  </form>
}
