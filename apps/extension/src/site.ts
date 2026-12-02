import { SITE } from './routes'

/**
 * The wallet's screens call the site's small server routes by relative address (/api/price, /api/starter…). An
 * extension page has no server of its own, so those calls go to kannuki.xyz (allowed by the host permission).
 */
const toSite = (url: string) => (url.startsWith('/api/') ? `${SITE}${url}` : url)

const nativeFetch = window.fetch.bind(window)
window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
  nativeFetch(typeof input === 'string' ? toSite(input) : input, init)

const NativeEventSource = window.EventSource
window.EventSource = class extends NativeEventSource {
  constructor(url: string | URL, init?: EventSourceInit) {
    super(typeof url === 'string' ? toSite(url) : url, init)
  }
}
