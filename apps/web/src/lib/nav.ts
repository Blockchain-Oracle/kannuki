/**
 * Where the wallet is running, and the few URL helpers that differ between the site and the browser extension.
 * On the site an in-app address is a path (/app?sheet=send). An extension page is one HTML file, so there the same
 * address lives in the #fragment (popup.html#/app?sheet=send). Everything else in the app is shared.
 */
export const SITE = 'https://kannuki.xyz'

export const inExtension = (): boolean =>
  typeof location !== 'undefined' && location.protocol.endsWith('-extension:')

function parts(): { path: string; search: string } {
  if (!inExtension()) return { path: location.pathname, search: location.search }
  const h = location.hash.slice(1) || '/app'
  const i = h.indexOf('?')
  return i < 0 ? { path: h, search: '' } : { path: h.slice(0, i), search: h.slice(i) }
}

/** The in-app path, e.g. /app/earn. */
export const appPath = (): string => parts().path
/** The in-app query string, e.g. ?sheet=send (or ''). */
export const appSearch = (): string => parts().search

const href = (url: string) => (inExtension() ? `#${url}` : url)
export const pushAppUrl = (url: string) => window.history.pushState(null, '', href(url))
export const replaceAppUrl = (url: string) => window.history.replaceState(null, '', href(url))

/** A full navigation that drops the current screen's state (after making or leaving a wallet). */
export function leaveTo(path: '/start' | '/app') {
  if (inExtension()) {
    location.hash = path
    location.reload()
  } else window.location.href = path
}

/** Which of the extension's windows this is; null on the site. */
export type ExtensionSurface = 'popup' | 'sidepanel' | 'tab'
export const extensionSurface = (): ExtensionSurface | null =>
  inExtension() ? ((document.documentElement.dataset.surface as ExtensionSurface | undefined) ?? 'tab') : null

interface ExtensionApi {
  tabs: { create(o: { url: string }): void }
  runtime: { getURL(path: string): string }
  windows: { getCurrent(): Promise<{ id?: number }> }
  sidePanel: { open(o: { windowId: number }): Promise<void> }
}
const ext = (): ExtensionApi | null => (globalThis as unknown as { chrome?: ExtensionApi }).chrome ?? null

/** Extension only: the same place in a full tab (needed for a new passkey, the camera and the microphone). */
export function openFullTab(path: string = appPath()) {
  const api = ext()
  if (!api) return
  api.tabs.create({ url: api.runtime.getURL(`/app.html#${path}`) })
  if (extensionSurface() === 'popup') window.close()
}

/** Extension popup only: keep the wallet open beside the page. */
export async function openSidePanel() {
  const api = ext()
  if (!api) return
  const win = await api.windows.getCurrent()
  if (win.id !== undefined) await api.sidePanel.open({ windowId: win.id })
  window.close()
}

/** The origin that links shared with other people or devices must use (never an extension address). */
export const siteOrigin = (): string => (inExtension() ? SITE : window.location.origin)

/**
 * The passkey's home. The extension claims kannuki.xyz through its host permission, so one passkey opens the wallet
 * on the site and in the extension.
 */
export const passkeyRpId = (): string => (inExtension() ? new URL(SITE).hostname : location.hostname)
