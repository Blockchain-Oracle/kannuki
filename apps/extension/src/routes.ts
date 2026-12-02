/** Which addresses are places inside the extension, and how to move between them. */
export const SITE = 'https://kannuki.xyz'

/** Paths the extension renders itself. Everything else belongs to the site. */
export const inApp = (url: string) =>
  url === '/app' || url.startsWith('/app/') || url.startsWith('/app?') || url.startsWith('/start')

export function goTo(url: string, replace = false) {
  if (!inApp(url)) {
    window.open(url.startsWith('/') ? `${SITE}${url}` : url, '_blank', 'noreferrer')
    return
  }
  if (replace) window.history.replaceState(null, '', `#${url}`)
  else window.location.hash = url
}

export type Surface = 'popup' | 'sidepanel' | 'tab' | 'approve'
export const surface = (): Surface =>
  (document.documentElement.dataset.surface as Surface | undefined) ?? 'tab'

/** The full-tab page: making a wallet (a new passkey) and the camera need a real tab. */
export function openInTab(path: string) {
  chrome.tabs.create({ url: chrome.runtime.getURL(`/app.html#${path}`) })
  if (surface() === 'popup') window.close()
}
