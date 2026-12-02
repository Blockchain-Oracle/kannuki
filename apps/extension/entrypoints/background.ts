import { defineBackground } from 'wxt/utils/define-background'

/**
 * The service worker does one thing: open the setup tab when the extension is first installed. Keys and signing
 * live in the pages, never here (a service worker is stopped after 30 seconds idle).
 */
export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('/app.html#/start') })
  })
})
