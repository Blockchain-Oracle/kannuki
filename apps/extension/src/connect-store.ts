import type { AskMethod, ConnectedAccount } from '@/lib/connect/protocol'

/** A request from a site that is waiting for the person's answer in the approval window. */
export interface PendingRequest {
  id: string
  /** The page's own id for the request (the answer goes back under it). */
  pageId: number
  tabId: number
  /** Where the request came from, as Chrome reports it (never taken from the page). */
  origin: string
  /** The one page load that asked. The answer goes to that load only, never to whatever the tab shows next. */
  doc: string
  favicon?: string
  method: AskMethod
  params: unknown
  at: number
}

const CONNECTED = 'kannuki:connected'
export const CONNECTED_KEY = CONNECTED
const NETWORK = 'kannuki:network'
const req = (id: string) => `kannuki:req:${id}`
const tx = (hash: string) => `kannuki:tx:${hash.toLowerCase()}`

/** Sites the person has connected, and what each was told about the account. */
export async function connectedSites(): Promise<Record<string, ConnectedAccount>> {
  return ((await chrome.storage.local.get(CONNECTED))[CONNECTED] as Record<string, ConnectedAccount>) ?? {}
}
export async function setConnected(origin: string, account: ConnectedAccount | null) {
  const all = await connectedSites()
  if (account) all[origin] = account
  else delete all[origin]
  await chrome.storage.local.set({ [CONNECTED]: all })
}

/**
 * The network the wallet is on, kept where the service worker can read it (the wallet itself lives in the pages'
 * IndexedDB). The wallet's pages write it whenever it changes.
 */
export const NETWORK_KEY = NETWORK
export async function liveNetwork(): Promise<'testnet' | 'mainnet'> {
  return (await chrome.storage.local.get(NETWORK))[NETWORK] === 'mainnet' ? 'mainnet' : 'testnet'
}
export const mirrorNetwork = (network: 'testnet' | 'mainnet') =>
  chrome.storage.local.set({ [NETWORK]: network })

/**
 * The account the wallet has open (its public half), kept beside the network for the same reason. A site is
 * connected to one account: while another is open the site sees none, so it never learns of an account the person
 * didn't show it, and what it shows is always what would sign.
 */
export const ACCOUNT_KEY = 'kannuki:account'
export type LiveAccount = Omit<ConnectedAccount, 'network'>
export async function liveAccount(): Promise<LiveAccount | null> {
  return ((await chrome.storage.local.get(ACCOUNT_KEY))[ACCOUNT_KEY] as LiveAccount | undefined) ?? null
}
export const mirrorAccount = (account: LiveAccount) => chrome.storage.local.set({ [ACCOUNT_KEY]: account })
/** The wallet is gone from this browser: no account is open, and no site stays connected to one that was. */
export const forgetWallet = () => chrome.storage.local.remove([ACCOUNT_KEY, CONNECTED])

export const savePending = (r: PendingRequest) => chrome.storage.session.set({ [req(r.id)]: r })
export async function takePending(id: string): Promise<PendingRequest | null> {
  return ((await chrome.storage.session.get(req(id)))[req(id)] as PendingRequest | undefined) ?? null
}
export const dropPending = (id: string) => chrome.storage.session.remove(req(id))

/**
 * A contract call Kannuki sent for an EVM app. It went out on the native lane, so QoreChain's EVM endpoint has no
 * receipt for it; Kannuki answers the app's receipt question from this record.
 */
export interface SentCall {
  /** What the app was given: 0x + the native transaction's hash. */
  hash: string
  nativeHash: string
  network: 'testnet' | 'mainnet'
  from: string
  to: string
  status: 'included' | 'failed' | 'unknown'
  height?: number
  gasUsed?: number
}
// Kept in local storage, not session storage: an app that asks for the receipt after the browser restarted must
// still get it, or it would think the call never landed and ask the person to send it again.
export const saveCall = (c: SentCall) => chrome.storage.local.set({ [tx(c.hash)]: c })
export async function sentCall(hash: string): Promise<SentCall | null> {
  return ((await chrome.storage.local.get(tx(hash)))[tx(hash)] as SentCall | undefined) ?? null
}

/** How many of a site's requests are waiting for an answer right now (a site can't stack approval windows). */
export async function pendingFrom(origin: string): Promise<number> {
  const all = (await chrome.storage.session.get(null)) as Record<string, PendingRequest | undefined>
  const fresh = Date.now() - 10 * 60_000
  return Object.entries(all).filter(
    ([k, r]) => k.startsWith('kannuki:req:') && r?.origin === origin && r.at > fresh,
  ).length
}
