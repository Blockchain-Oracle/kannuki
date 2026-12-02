import '../assets/app.css'
import './site'
import { createRoot } from 'react-dom/client'
import { App } from './app'

// The popup's "side panel" button hands over where it was; the panel picks that up once (now, or live if it's open).
const HANDOFF_KEY = 'kannuki:handoff'
function takeHandoff(raw: string | null) {
  if (!raw || document.documentElement.dataset.surface !== 'sidepanel') return
  localStorage.removeItem(HANDOFF_KEY)
  try {
    const { to, at } = JSON.parse(raw) as { to?: string; at?: number }
    if (typeof to === 'string' && to.startsWith('/app') && Date.now() - (at ?? 0) < 15_000)
      window.location.hash = to
  } catch {
    // not ours
  }
}
takeHandoff(localStorage.getItem(HANDOFF_KEY))
window.addEventListener('storage', (e) => {
  if (e.key === HANDOFF_KEY) takeHandoff(e.newValue)
})

const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)
