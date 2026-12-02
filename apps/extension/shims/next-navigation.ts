/**
 * The web app's screens import Next's router. In the extension there is no Next, so these are the same hooks over the
 * page's #fragment (see apps/web/src/lib/nav.ts): popup.html#/app/earn?sheet=send.
 */
import { useMemo, useSyncExternalStore } from 'react'
import { goTo } from '../src/routes'

const listeners = new Set<() => void>()
const emit = () => {
  for (const l of listeners) l()
}
window.addEventListener('hashchange', emit)
window.addEventListener('popstate', emit)
// pushState and replaceState raise no event of their own; the app's sheets use them.
for (const m of ['pushState', 'replaceState'] as const) {
  const original = window.history[m].bind(window.history)
  window.history[m] = (...args: Parameters<History['pushState']>) => {
    original(...args)
    emit()
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const hash = () => window.location.hash.slice(1) || '/app'

export function usePathname(): string {
  const h = useSyncExternalStore(subscribe, hash)
  return h.split('?')[0] ?? '/app'
}

export function useSearchParams(): URLSearchParams {
  const h = useSyncExternalStore(subscribe, hash)
  return useMemo(() => new URLSearchParams(h.split('?')[1] ?? ''), [h])
}

export function useRouter() {
  return useMemo(
    () => ({
      push: (url: string) => goTo(url),
      replace: (url: string) => goTo(url, true),
      back: () => window.history.back(),
      refresh: () => emit(),
      prefetch: () => {},
    }),
    [],
  )
}

export function notFound(): never {
  throw new Error('Not found')
}
