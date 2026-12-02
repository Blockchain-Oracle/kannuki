import { defineBackground } from 'wxt/utils/define-background'
import { type ConnectMethod, ERR } from '@/lib/connect/protocol'
import { connectedSites, savePending, setConnected } from '../src/connect-store'

/**
 * The service worker. It opens the setup tab on install, and it is the doorman for sites: it knows which site is
 * asking (from Chrome), answers what needs no approval, and opens the approval window for everything else. Keys and
 * signing live in the extension's pages, never here (a service worker is stopped after 30 seconds idle).
 */
const METHODS: ConnectMethod[] = [
  'kannuki_connect',
  'kannuki_accounts',
  'kannuki_disconnect',
  'kannuki_signMessage',
  'kannuki_send',
]

type Answer = { pending: true } | { result: unknown } | { error: { code: number; message: string } }

async function handle(
  msg: { id: number; method: string; params: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<Answer> {
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : '')
  const tabId = sender.tab?.id
  if (!origin || tabId === undefined) return { error: ERR.unsupported }
  if (!METHODS.includes(msg.method as ConnectMethod)) return { error: ERR.unsupported }
  const method = msg.method as ConnectMethod
  const sites = await connectedSites()

  if (method === 'kannuki_accounts') return { result: sites[origin] ?? null }
  if (method === 'kannuki_disconnect') {
    await setConnected(origin, null)
    return { result: true }
  }
  if (method !== 'kannuki_connect' && !sites[origin]) return { error: ERR.unauthorized }

  // Everything else is the person's call, in the extension's own window.
  const id = crypto.randomUUID()
  await savePending({
    id,
    pageId: msg.id,
    tabId,
    origin,
    favicon: sender.tab?.favIconUrl,
    method,
    params: msg.params,
    at: Date.now(),
  })
  await chrome.windows.create({
    url: chrome.runtime.getURL(`/approve.html#/approve?id=${id}`),
    type: 'popup',
    width: 420,
    height: 740,
  })
  return { pending: true }
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('/app.html#/start') })
  })
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.kind !== 'kannuki-request') return
    handle(msg, sender).then(sendResponse, () => sendResponse({ error: ERR.unsupported }))
    return true
  })
})
