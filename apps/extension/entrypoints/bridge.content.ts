import { defineContentScript } from 'wxt/utils/define-content-script'

/**
 * The messenger between the page's `window.kannuki` and the extension. It passes requests one way and answers and
 * events the other, and adds nothing: the extension's own record of which site is asking comes from Chrome, not from
 * the page.
 */
export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  runAt: 'document_start',
  main() {
    // This page load's own name. An answer or an event carrying another name (the tab moved on) is dropped.
    const DOC = crypto.randomUUID()
    const answer = (id: number, body: { result?: unknown; error?: { code: number; message: string } }) =>
      window.postMessage({ target: 'kannuki-page', id, ...body }, window.location.origin)

    window.addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data as { target?: string; id?: number; method?: string; params?: unknown }
      if (m?.target !== 'kannuki-bridge' || typeof m.id !== 'number' || typeof m.method !== 'string') return
      const id = m.id
      chrome.runtime
        .sendMessage({ kind: 'kannuki-request', id, doc: DOC, method: m.method, params: m.params })
        .then((r: { pending?: boolean; result?: unknown; error?: { code: number; message: string } }) => {
          // A request that needs the person's approval is answered later, from the approval window.
          if (!r?.pending) answer(id, r ?? { error: { code: 4900, message: 'Kannuki did not answer.' } })
        })
        .catch(() =>
          answer(id, { error: { code: 4900, message: 'Kannuki is not reachable. Reload the page.' } }),
        )
    })

    chrome.runtime.onMessage.addListener(
      (
        m: {
          kind?: string
          id?: number
          result?: unknown
          error?: { code: number; message: string }
          event?: string
          data?: unknown
          origin?: string
          doc?: string
        },
        _sender: unknown,
        sendResponse: (alive: boolean) => void,
      ) => {
        // The approval window asks, right before it signs, whether this is still the page load that asked.
        if (m?.kind === 'kannuki-ping') {
          sendResponse(m.doc === DOC)
          return
        }
        // Meant for another site, or for a page this tab has since left.
        if (m?.origin && m.origin !== window.location.origin) return
        if (m?.doc && m.doc !== DOC) return
        // An approval's answer always names the page load it belongs to.
        if (m?.kind === 'kannuki-result' && typeof m.id === 'number' && m.doc === DOC)
          answer(m.id, { result: m.result, error: m.error })
        if (m?.kind === 'kannuki-event' && typeof m.event === 'string')
          window.postMessage(
            { target: 'kannuki-page-event', event: m.event, data: m.data },
            window.location.origin,
          )
      },
    )
  },
})
