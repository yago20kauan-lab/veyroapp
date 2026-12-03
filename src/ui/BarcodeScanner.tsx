import { useEffect, useRef, useState } from 'react'
import { BottomSheet } from './overlays'
import { PrimaryButton } from './primitives'
import type { Food } from '../db/schema'
import { lookupBarcode } from '../lib/barcode'
import { validEan } from '../domain/barcode'
import { haptic } from '../lib/haptics'

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type Stop = () => void

/** Câmera traseira lendo EAN/UPC. Usa o leitor nativo quando existe (Android) e o ZXing nos outros (iPhone). */
async function startScan(video: HTMLVideoElement, onCode: (c: string) => void): Promise<Stop> {
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  if (BD) {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    video.srcObject = stream
    await video.play()
    const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
    let alive = true
    const loop = async () => {
      if (!alive) return
      try {
        const r = await det.detect(video)
        if (r[0]?.rawValue) onCode(r[0].rawValue)
      } catch { /* quadro ruim */ }
      if (alive) setTimeout(loop, 180)
    }
    void loop()
    return () => { alive = false; stream.getTracks().forEach((t) => t.stop()) }
  }
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const { BarcodeFormat, DecodeHintType } = await import('@zxing/library')
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]])
  const reader = new BrowserMultiFormatReader(hints as never, { delayBetweenScanAttempts: 150 })
  const ctrl = await reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, video, (res) => { if (res) onCode(res.getText()) })
  return () => ctrl.stop()
}

export function BarcodeScanner({ open, onClose, onFound }: { open: boolean; onClose: () => void; onFound: (f: Food) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'scan' | 'busy' | 'nocam' | 'notfound' | 'error'>('scan')
  const [msg, setMsg] = useState('')
  const [manual, setManual] = useState('')
  const handled = useRef(false)

  async function look(code: string) {
    if (handled.current) return
    handled.current = true
    haptic('medium')
    setState('busy')
    const r = await lookupBarcode(code)
    if ('food' in r) { onFound(r.food); onClose(); return }
    handled.current = false
    if ('notFound' in r) { setState('notfound'); setMsg(code) } else { setState('error'); setMsg(r.error) }
  }

  useEffect(() => {
    if (!open) return
    handled.current = false
    setState('scan'); setManual('')
    let stop: Stop | null = null
    let dead = false
    const v = video.current
    if (!v) return
    startScan(v, (c) => { if (validEan(c)) { stop?.(); void look(c) } })
      .then((s) => { if (dead) s(); else stop = s })
      .catch(() => { if (!dead) setState('nocam') })
    return () => { dead = true; stop?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <BottomSheet open={open} onClose={onClose} title="Ler código de barras">
      <div className="relative mb-3 aspect-[4/3] overflow-hidden rounded-card bg-black">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {state === 'scan' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-28 w-[78%] rounded-xl border-2 border-lime/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]">
              <div className="absolute inset-x-3 top-1/2 h-0.5 animate-pulse bg-lime" />
            </div>
          </div>
        )}
        {state !== 'scan' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-6 text-center text-sm">
            {state === 'busy' && <span>Procurando o produto…</span>}
            {state === 'nocam' && <span>Sem acesso à câmera. Libere a câmera para o VEYRO nos ajustes ou digite o código abaixo.</span>}
            {state === 'notfound' && <span>Produto {msg} não está na base aberta de alimentos. Cadastre em Dieta → Alimentos com os valores da embalagem.</span>}
            {state === 'error' && <span>{msg}</span>}
          </div>
        )}
      </div>
      <p className="mb-2 text-xs text-muted">Aponte para o código da embalagem. Os valores vêm do Open Food Facts (por 100 g) e ficam salvos no seu aparelho.</p>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (manual.replace(/\D/g, '').length >= 8) void look(manual) }}>
        <input inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ou digite o código" className="h-12 min-w-0 flex-1 rounded-btn border border-border bg-surface2 px-3 text-base outline-none focus:border-lime" />
        <PrimaryButton type="submit" disabled={manual.replace(/\D/g, '').length < 8 || state === 'busy'}>Buscar</PrimaryButton>
      </form>
    </BottomSheet>
  )
}
