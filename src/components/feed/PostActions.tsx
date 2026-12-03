import { useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { FEED_CAPTION_LIMIT, type WorkoutPost } from '../../lib/workoutFeed'
import { Button } from '../shared/Button'
import { BottomSheet, SheetCloseButton } from '../shared/BottomSheet'

export function PostActions({ post, onDelete, onSave }: { post: WorkoutPost; onDelete: () => void; onSave: (caption: string) => Promise<void> }) {
  const [panel, setPanel] = useState<'actions' | 'edit'>()
  const [caption, setCaption] = useState(post.caption)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => { if (!busy) setPanel(undefined) }
  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave(caption.trim())
      setPanel(undefined)
    } catch { setError('Could not save your caption. Try again.') }
    finally { setBusy(false) }
  }
  return <>
    <button type="button" aria-label="Post options" aria-haspopup="dialog" className="relative hit-target grid size-7 -my-1 place-items-center" onClick={() => setPanel('actions')}>
      <Ellipsis size={18} aria-hidden />
    </button>
    {panel && <BottomSheet label={panel === 'actions' ? 'Post options' : 'Edit post'} onClose={close}>
      <div className="space-y-3 px-5 pt-5 pb-edge">
        <div className="flex justify-between"><h2 className="font-semibold">{panel === 'actions' ? 'Post options' : 'Edit post'}</h2><SheetCloseButton onClose={close} /></div>
        {panel === 'actions' ? <div className="grid gap-2">
          <Button variant="secondary" onClick={() => { setCaption(post.caption); setError(''); setPanel('edit') }}>Edit post</Button>
          <Button variant="danger" onClick={() => { setPanel(undefined); onDelete() }}>Delete post</Button>
        </div> : <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void save() }}>
          <label className="grid gap-2">Caption<textarea className="rounded-xl border border-[#333] bg-[#161616] p-3" rows={3}
            value={caption} disabled={busy} maxLength={FEED_CAPTION_LIMIT} onChange={e => setCaption(e.target.value)} /></label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
        </form>}
      </div>
    </BottomSheet>}
  </>
}
