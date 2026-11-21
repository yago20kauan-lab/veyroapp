import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/unbounded/latin-700.css'
import '@fontsource/unbounded/latin-800.css'
import './index.css'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { seedGlobals } from './db/seed'

(window as unknown as { __veyroBooted?: boolean }).__veyroBooted = true

seedGlobals().catch((e) => console.error('seed', e?.name, e?.message, e?.failures?.[0]?.message))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
