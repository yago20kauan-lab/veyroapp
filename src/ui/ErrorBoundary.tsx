import { Component, type ReactNode } from 'react'

/** Nunca deixar a tela em branco: mostra o erro e oferece recarregar (limpando só o cache de arquivos). */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error) {
    console.error('VEYRO', error)
  }
  render() {
    const e = this.state.error
    if (!e) return this.props.children
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 px-8 text-center">
        <div className="font-display text-4xl font-extrabold text-lime">V</div>
        <p className="font-semibold">Algo deu errado ao abrir esta tela.</p>
        <p className="max-w-xs break-words text-xs text-muted">{e.message}</p>
        <button className="h-11 rounded-full bg-lime px-6 font-semibold text-onlime" onClick={() => { sessionStorage.removeItem('veyro-recover-at'); const s = document.createElement('script'); s.src = './recover.js?' + Date.now(); document.head.appendChild(s) }}>Recarregar</button>
        <button className="text-sm text-muted" onClick={() => { location.hash = '#/'; location.reload() }}>Voltar ao início</button>
      </div>
    )
  }
}
