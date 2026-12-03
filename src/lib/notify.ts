/**
 * Notificações locais (sem servidor). Funcionam no Android e no computador com o app aberto ou em segundo plano
 * recente; no iPhone, só com o app instalado na tela inicial e aberto (o iOS congela apps da web em segundo plano).
 */
export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator

export const notifyPermission = (): NotificationPermission | 'unsupported' => (notifySupported() ? Notification.permission : 'unsupported')

export async function askNotify(): Promise<boolean> {
  if (!notifySupported()) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission === 'denied') return false
  return (await Notification.requestPermission()) === 'granted'
}

export async function notify(title: string, body: string, tag = 'veyro', url = '/') {
  if (notifyPermission() !== 'granted') return false
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.showNotification(title, {
      body,
      tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
      // campos aceitos pelo Chrome/Android (fora da tipagem padrão)
      ...({ renotify: true, vibrate: [220, 120, 220, 120, 400] } as object),
    })
    return true
  } catch {
    return false
  }
}

const timers = new Map<string, number>()

/** Agenda uma notificação para `at` (ms). Substitui outra com a mesma tag. */
export function notifyAt(at: number, title: string, body: string, tag: string, url = '/') {
  cancelNotify(tag)
  const ms = at - Date.now()
  if (ms <= 0) return
  timers.set(tag, window.setTimeout(() => {
    timers.delete(tag)
    // com o app na tela, quem avisa é o próprio app (bipe/vibração)
    if (document.visibilityState !== 'visible') void notify(title, body, tag, url)
  }, ms))
}

export function cancelNotify(tag: string) {
  const t = timers.get(tag)
  if (t) window.clearTimeout(t)
  timers.delete(tag)
}
