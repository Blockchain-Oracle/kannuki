'use client'

/**
 * The wallet as this browser holds it: the sealed record from IndexedDB, the active account and the network. Secrets
 * are never kept here; `withActive` opens the lock for one action (keys/session.ts).
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { UnifiedAccount } from '@/lib/chain/account'
import { NETWORKS, type Network, type NetworkId } from '@/lib/chain/network'
import { keyTwoStatus } from '@/lib/chain/reads'
import { publicKeyOn, withAccount } from '@/lib/keys/session'
import {
  exclusive,
  loadWallet,
  onWalletSaved,
  type StoredAccount,
  type StoredWallet,
  saveWallet,
} from '@/lib/keys/store'

interface WalletState {
  status: 'loading' | 'none' | 'ready'
  wallet: StoredWallet | null
  account: StoredAccount | null
  network: NetworkId
  net: Network
  setNetwork: (n: NetworkId) => Promise<void>
  setWallet: (w: StoredWallet | null) => void
  update: (patch: Partial<StoredWallet>) => Promise<void>
  /** "Look around": our public wallet, read-only, for anyone without a wallet yet (nothing can be signed). */
  lookOnly: boolean
  /** Run `fn` with the active account's two keys (one Face ID prompt). */
  withActive: <T>(fn: (account: UnifiedAccount) => Promise<T>) => Promise<T>
}

const Ctx = createContext<WalletState | null>(null)

export const LOOK_KEY = 'kannuki:look'

/** The public rob-me wallet as a read-only wallet record (its key two read from the chain, for the Protected badge). */
async function lookAroundWallet(): Promise<StoredWallet | null> {
  const cfg = (await fetch('/api/rob').then((r) => r.json())) as {
    ready?: boolean
    qor1?: string
    evm?: string
  }
  if (!cfg.ready || !cfg.qor1 || !cfg.evm) return null
  const key = await keyTwoStatus(NETWORKS.testnet, cfg.qor1).catch(() => null)
  return {
    v: 1,
    createdAt: new Date().toISOString(),
    lock: { v: 1, kind: 'browser', info: 'kannuki/seal/v1', iv: '', sealed: '' },
    accounts: [
      {
        index: 0,
        name: 'Public wallet',
        qor1: cfg.qor1,
        evm: cfg.evm,
        pqPublicKeyHex: key?.publicKeyHex ?? '',
      },
    ],
    activeIndex: 0,
    network: 'testnet',
    backupSavedAt: new Date().toISOString(),
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WalletState['status']>('loading')
  const [wallet, setWalletState] = useState<StoredWallet | null>(null)
  const [lookOnly, setLookOnly] = useState(false)

  useEffect(() => {
    loadWallet()
      .then(async (w) => {
        if (!w && sessionStorage.getItem(LOOK_KEY) === '1') {
          const look = await lookAroundWallet().catch(() => null)
          if (look) {
            setLookOnly(true)
            setWalletState(look)
            setStatus('ready')
            return
          }
        }
        setWalletState(w ?? null)
        setStatus(w ? 'ready' : 'none')
      })
      .catch(() => setStatus('none'))
  }, [])

  // Another tab (or another page of the extension) saved the wallet: this one reloads it, so it never signs or
  // saves from an old copy.
  useEffect(() => {
    if (lookOnly) return
    return onWalletSaved(() => {
      void loadWallet().then((w) => {
        setWalletState(w ?? null)
        setStatus(w ? 'ready' : 'none')
      })
    })
  }, [lookOnly])

  const setWallet = useCallback((w: StoredWallet | null) => {
    setWalletState(w)
    setStatus(w ? 'ready' : 'none')
  }, [])

  const update = useCallback(
    async (patch: Partial<StoredWallet>) => {
      if (!wallet || lookOnly) return
      // The patch goes onto what is stored now, not onto this tab's copy (which another tab may have outdated).
      const next = await exclusive(async () => {
        const merged = { ...((await loadWallet()) ?? wallet), ...patch }
        await saveWallet(merged)
        return merged
      })
      setWalletState(next)
    },
    [wallet, lookOnly],
  )

  const network: NetworkId = wallet?.network ?? 'testnet'
  const stored = wallet
    ? (wallet.accounts.find((a) => a.index === wallet.activeIndex) ?? wallet.accounts[0])
    : null
  // Key two's public half as this network should hold it (mid lock change the two networks can differ).
  const account = useMemo(
    () => (stored ? { ...stored, pqPublicKeyHex: publicKeyOn(stored, network) } : null),
    [stored, network],
  )

  const value = useMemo<WalletState>(
    () => ({
      status,
      wallet,
      account,
      network,
      net: NETWORKS[network],
      setNetwork: (n) => update({ network: n }),
      setWallet,
      update,
      lookOnly,
      withActive: async (fn) => {
        if (lookOnly) throw new Error('This is our public wallet: make your own to sign anything.')
        if (!wallet || !account) throw new Error('no wallet')
        // Sign with the wallet as it is stored now: after a lock change or a move to the phone in another tab, this
        // tab's copy still holds the old sealed keys.
        const fresh = (await loadWallet()) ?? wallet
        if (!fresh.accounts.some((a) => a.index === account.index))
          throw new Error('This account is no longer in the wallet.')
        return withAccount(fresh, account.index, fn, network)
      },
    }),
    [status, wallet, account, network, setWallet, update, lookOnly],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useWallet(): WalletState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWallet outside WalletProvider')
  return v
}
