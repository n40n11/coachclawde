import { useEffect, useRef, useState } from 'react'
import { Ellipsis } from 'lucide-react'
import { FEED_CAPTION_LIMIT, type PostChanges, type WorkoutPost } from '../../lib/workoutFeed'
import { Button } from '../shared/Button'
import { FullScreenDialog } from '../shared/FullScreenDialog'

export function PostActions({ post, onDelete, onSave }: { post: WorkoutPost; onDelete: () => void; onSave: (changes: PostChanges) => Promise<void> }) {
  const [panel, setPanel] = useState<'actions' | 'edit'>()
  const [caption, setCaption] = useState(post.caption)
  const [showDetails, setShowDetails] = useState(post.show_details !== false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const anchor = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (panel !== 'actions') return
    const outside = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) setPanel(undefined)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [panel])
  const close = () => { if (!busy) setPanel(undefined) }
  async function save() {
    setBusy(true)
    setError('')
    try {
      await onSave({ caption: caption.trim(), showDetails })
      setPanel(undefined)
    } catch { setError('Could not save your post. Try again.') }
    finally { setBusy(false) }
  }
  return <>
    <div ref={anchor} className="relative" onBlur={e => {
      if (panel === 'actions' && !e.currentTarget.contains(e.relatedTarget)) setPanel(undefined)
    }} onKeyDown={e => {
      if (panel === 'actions' && e.key === 'Escape') { setPanel(undefined); trigger.current?.focus() }
    }}>
      <button ref={trigger} type="button" aria-label="Post options" aria-expanded={panel === 'actions'}
        className="relative hit-target grid size-7 -my-1 place-items-center" onClick={() => setPanel(panel === 'actions' ? undefined : 'actions')}>
        <Ellipsis size={18} aria-hidden />
      </button>
      {panel === 'actions' && <div aria-label="Post options" role="group" className="absolute right-0 top-full z-30 mt-2 w-40 rounded-xl border border-[#373737] bg-[#191919] p-1 shadow-xl">
        <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm hover:bg-[#282828]" onClick={() => {
          trigger.current?.focus(); setCaption(post.caption); setShowDetails(post.show_details !== false); setError(''); setPanel('edit')
        }}>Edit post</button>
        <button className="block min-h-11 w-full rounded-lg px-3 text-left text-sm text-red-400 hover:bg-[#282828]" onClick={() => {
          trigger.current?.focus(); setPanel(undefined); onDelete()
        }}>Delete post</button>
      </div>}
    </div>
    {panel === 'edit' && <FullScreenDialog title="Edit post" onClose={close}>
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); void save() }}>
        <label className="grid gap-2">Caption<textarea className="rounded-xl border border-[#333] bg-[#161616] p-3" rows={3}
          value={caption} disabled={busy} maxLength={FEED_CAPTION_LIMIT} onChange={e => setCaption(e.target.value)} /></label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-[#e07f5e]" checked={showDetails} disabled={busy}
            onChange={e => setShowDetails(e.target.checked)} />
          Show weights and times
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
      </form>
    </FullScreenDialog>}
  </>
}
