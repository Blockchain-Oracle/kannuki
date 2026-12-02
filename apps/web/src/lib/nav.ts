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
export type ExtensionSurface = 'popup' | 'sidepanel' | 'tab' | 'approve'
export const extensionSurface = (): ExtensionSurface | null =>
  inExtension() ? ((document.documentElement.dataset.surface as ExtensionSurface | undefined) ?? 'tab') : null

interface ExtensionApi {
  tabs: { create(o: { url: string }): void }
  runtime: { getURL(path: string): string }
  windows: { getCurrent(): Promise<{ id?: number }> }
  sidePanel: { open(o: { windowId: number }): Promise<void> }
}
// Chrome gives ordinary web pages a `chrome` object too (without these APIs), so being in the extension is checked first.
const ext = (): ExtensionApi | null => {
  if (!inExtension()) return null
  const api = (globalThis as unknown as { chrome?: Partial<ExtensionApi> }).chrome
  return api?.tabs && api.runtime && api.windows && api.sidePanel ? (api as ExtensionApi) : null
}

/** Extension only: the same place, with its open flow, in a full tab (a new passkey, the camera and the microphone need one). */
export function openFullTab(path: string = appPath() + appSearch()) {
  const api = ext()
  if (!api) return
  api.tabs.create({ url: api.runtime.getURL(`/app.html#${path}`) })
  if (extensionSurface() === 'popup') window.close()
}

let windowId: number | undefined
/** Extension only: learn this window's id ahead of time. Chrome opens the side panel only inside the click itself. */
export function primeExtension() {
  void ext()
    ?.windows.getCurrent()
    .then((w) => {
      windowId = w.id
    })
}

/** Where the popup was when it handed over to the side panel (read once by the panel; extension pages share storage). */
export const HANDOFF_KEY = 'kannuki:handoff'

/** Extension popup only: keep the wallet, and whatever flow is open, beside the page. Call straight from a click. */
export function openSidePanel() {
  const api = ext()
  if (!api || windowId === undefined) return
  localStorage.setItem(HANDOFF_KEY, JSON.stringify({ to: appPath() + appSearch(), at: Date.now() }))
  void api.sidePanel.open({ windowId }).then(() => window.close())
}

/** The origin that links shared with other people or devices must use (never an extension address). */
export const siteOrigin = (): string => (inExtension() ? SITE : window.location.origin)

/**
 * The passkey's home. The extension claims kannuki.xyz through its host permission, so one passkey opens the wallet
 * on the site and in the extension.
 */
export const passkeyRpId = (): string => (inExtension() ? new URL(SITE).hostname : location.hostname)
