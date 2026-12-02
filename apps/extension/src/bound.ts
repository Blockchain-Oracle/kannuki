import { useCallback, useEffect, useState } from 'react'
import type { UnifiedAccount } from '@/lib/chain/account'
import type { ConnectedAccount } from '@/lib/connect/protocol'
import { useWallet } from '@/lib/wallet/wallet-context'
import { CONNECTED_KEY, connectedSites, type PendingRequest } from './connect-store'

/**
 * The account a site is connected to, kept live while the approval window is open: `undefined` while it is being
 * read, `null` when the site isn't connected (it was disconnected after it asked). A site is connected to one
 * account, so the window never acts on a reading that might be stale or missing.
 */
export function useConnectedTo(origin: string | undefined): ConnectedAccount | null | undefined {
  const [to, setTo] = useState<ConnectedAccount | null | undefined>(undefined)
  useEffect(() => {
    if (!origin) return
    let on = true
    const read = () =>
      connectedSites().then((all) => {
        if (on) setTo(all[origin] ?? null)
      })
    void read()
    const changed = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && CONNECTED_KEY in changes) void read()
    }
    chrome.storage.onChanged.addListener(changed)
    return () => {
      on = false
      chrome.storage.onChanged.removeListener(changed)
    }
  }, [origin])
  return to
}

/** The site's connection changed between the window opening and the signature. */
export class NotBound extends Error {
  constructor(why = 'This site isn’t connected to this account any more.') {
    super(why)
  }
}

const TEN_MINUTES = 10 * 60_000

/**
 * Open the lock for one action, and sign only if everything the window showed still holds at that moment (after
 * the lock opens, against what is stored and loaded now):
 *  - the site is still connected, and to the account about to sign;
 *  - the request is younger than ten minutes;
 *  - the page that asked is still the one in that tab (it answers a ping with its own page-load id). A page that
 *    was closed or moved on gets nothing signed: its app would never hear the answer and would ask again.
 */
export function useWithBound(
  req: Pick<PendingRequest, 'origin' | 'tabId' | 'doc' | 'at'> | null | undefined,
) {
  const { withActive } = useWallet()
  const origin = req?.origin
  const tabId = req?.tabId
  const doc = req?.doc
  const at = req?.at
  return useCallback(
    <T>(fn: (account: UnifiedAccount) => Promise<T>) =>
      withActive(async (acct) => {
        const bound = origin ? (await connectedSites())[origin] : undefined
        if (!bound || bound.qor1 !== acct.cosmos) throw new NotBound()
        if (at === undefined || Date.now() - at >= TEN_MINUTES)
          throw new NotBound('This request waited too long. Ask again from the site.')
        const alive =
          tabId !== undefined &&
          (await chrome.tabs.sendMessage(tabId, { kind: 'kannuki-ping', doc }).catch(() => false)) === true
        if (!alive) throw new NotBound('The page that asked has closed or moved on. Nothing was signed.')
        return fn(acct)
      }),
    [withActive, origin, tabId, doc, at],
  )
}
