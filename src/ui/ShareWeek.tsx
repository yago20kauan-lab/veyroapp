import { useEffect, useState } from 'react'
import { BottomSheet } from './overlays'
import { PrimaryButton } from './primitives'
import { drawWeekCard, weekCardData } from '../lib/weekCard'
import { shareOrDownload } from '../lib/timelapse'
import { getProfile } from '../lib/plan'

/** Botão + prévia do card da semana (formato story) para compartilhar. */
export function ShareWeek({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    let dead = false
    setBlob(null); setUrl(null)
    void (async () => {
      const p = await getProfile()
      const b = await drawWeekCard(await weekCardData(p?.name ?? ''))
      if (dead) return
      setBlob(b); setUrl(URL.createObjectURL(b))
    })()
    return () => { dead = true }
  }, [open])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  return (
    <>
      <button onClick={() => setOpen(true)} className={`flex w-full items-center justify-between rounded-card border border-lime/30 bg-lime/[0.06] px-4 py-3.5 text-left ${className}`}>
        <span><span className="block font-semibold">📸 Compartilhar minha semana</span><span className="text-xs text-muted">Card para o story com rank, treinos e dieta</span></span>
        <span className="text-lime">›</span>
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Sua semana" footer={
        <PrimaryButton full disabled={!blob} onClick={() => blob && shareOrDownload(blob, 'veyro-semana.png')}>Compartilhar</PrimaryButton>
      }>
        <div className="mx-auto aspect-[9/16] w-[62%] overflow-hidden rounded-2xl border border-border bg-surface2">
          {url ? <img src={url} alt="Card da semana" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-sm text-muted">Montando o card…</div>}
        </div>
      </BottomSheet>
    </>
  )
}
