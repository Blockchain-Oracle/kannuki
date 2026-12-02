import type { ConnectedAccount, ConnectMethod } from '@/lib/connect/protocol'

/** A request from a site that is waiting for the person's answer in the approval window. */
export interface PendingRequest {
  id: string
  /** The page's own id for the request (the answer goes back under it). */
  pageId: number
  tabId: number
  /** Where the request came from, as Chrome reports it (never taken from the page). */
  origin: string
  favicon?: string
  method: ConnectMethod
  params: unknown
  at: number
}

const CONNECTED = 'kannuki:connected'
const req = (id: string) => `kannuki:req:${id}`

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

export const savePending = (r: PendingRequest) => chrome.storage.session.set({ [req(r.id)]: r })
export async function takePending(id: string): Promise<PendingRequest | null> {
  return ((await chrome.storage.session.get(req(id)))[req(id)] as PendingRequest | undefined) ?? null
}
export const dropPending = (id: string) => chrome.storage.session.remove(req(id))
