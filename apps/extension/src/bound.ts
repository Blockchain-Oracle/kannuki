import { useCallback, useEffect, useState } from 'react'
import type { UnifiedAccount } from '@/lib/chain/account'
import type { ConnectedAccount } from '@/lib/connect/protocol'
import { useWallet } from '@/lib/wallet/wallet-context'
import { CONNECTED_KEY, connectedSites } from './connect-store'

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
  constructor() {
    super('This site isn’t connected to this account any more.')
  }
}

/**
 * Open the lock for one action, and sign only if the site is still connected to the account about to sign. The check
 * runs at the last moment (after the lock opens), against what is stored now, not what the window read when it opened.
 */
export function useWithBound(origin: string | undefined) {
  const { withActive } = useWallet()
  return useCallback(
    <T>(fn: (account: UnifiedAccount) => Promise<T>) =>
      withActive(async (acct) => {
        const bound = origin ? (await connectedSites())[origin] : undefined
        if (!bound || bound.qor1 !== acct.cosmos) throw new NotBound()
        return fn(acct)
      }),
    [withActive, origin],
  )
}
