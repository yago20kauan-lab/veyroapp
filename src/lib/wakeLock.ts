import { useEffect } from 'react'

type Sentinel = { release: () => Promise<void>; released?: boolean }

/** Mantém a tela acesa enquanto `active` for true (treino aberto). Volta a pedir quando o app reabre. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock
    if (!active || !wl) return
    let lock: Sentinel | null = null
    let dead = false
    const take = async () => {
      if (dead || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        lock = await wl.request('screen')
      } catch {
        /* sem bateria, modo economia ou sem suporte: segue sem travar a tela */
      }
    }
    const onVis = () => void take()
    void take()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      dead = true
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
