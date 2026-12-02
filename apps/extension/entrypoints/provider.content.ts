import { defineContentScript } from 'wxt/utils/define-content-script'

/**
 * Runs in the page's own world and gives it `window.kannuki`: a small object a site can ask to connect, to sign a
 * message, or to send QOR. It holds nothing and decides nothing: every request crosses to the extension, and the
 * person approves it there. This script reads nothing from the page.
 */
export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const w = window as unknown as { kannuki?: unknown }
    if (w.kannuki) return
    let next = 1
    const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>()

    window.addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data as {
        target?: string
        id?: number
        result?: unknown
        error?: { code: number; message: string }
      }
      if (m?.target !== 'kannuki-page' || typeof m.id !== 'number') return
      const p = waiting.get(m.id)
      if (!p) return
      waiting.delete(m.id)
      if (m.error) p.reject(Object.assign(new Error(m.error.message), { code: m.error.code }))
      else p.resolve(m.result)
    })

    w.kannuki = Object.freeze({
      isKannuki: true,
      version: '1',
      request(args: { method: string; params?: unknown }) {
        return new Promise((resolve, reject) => {
          if (!args || typeof args.method !== 'string') {
            reject(Object.assign(new Error('request({ method, params }) is required.'), { code: 4200 }))
            return
          }
          const id = next++
          waiting.set(id, { resolve, reject })
          window.postMessage(
            { target: 'kannuki-bridge', id, method: args.method, params: args.params ?? null },
            window.location.origin,
          )
        })
      },
    })
    window.dispatchEvent(new Event('kannuki#initialized'))
  },
})
