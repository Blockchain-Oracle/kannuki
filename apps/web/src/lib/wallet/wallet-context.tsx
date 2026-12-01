'use client'

/**
 * The wallet as this browser holds it: the sealed record from IndexedDB, the active account and the network. Secrets
 * are never kept here; `withActive` opens the lock for one action (keys/session.ts).
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { UnifiedAccount } from '@/lib/chain/account'
import { NETWORKS, type Network, type NetworkId } from '@/lib/chain/network'
import { withAccount } from '@/lib/keys/session'
import { loadWallet, type StoredAccount, type StoredWallet, saveWallet } from '@/lib/keys/store'

interface WalletState {
  status: 'loading' | 'none' | 'ready'
  wallet: StoredWallet | null
  account: StoredAccount | null
  network: NetworkId
  net: Network
  setNetwork: (n: NetworkId) => Promise<void>
  setWallet: (w: StoredWallet | null) => void
  update: (patch: Partial<StoredWallet>) => Promise<void>
  /** Run `fn` with the active account's two keys (one Face ID prompt). */
  withActive: <T>(fn: (account: UnifiedAccount) => Promise<T>) => Promise<T>
}

const Ctx = createContext<WalletState | null>(null)

export function WalletProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WalletState['status']>('loading')
  const [wallet, setWalletState] = useState<StoredWallet | null>(null)

  useEffect(() => {
    loadWallet()
      .then((w) => {
        setWalletState(w ?? null)
        setStatus(w ? 'ready' : 'none')
      })
      .catch(() => setStatus('none'))
  }, [])

  const setWallet = useCallback((w: StoredWallet | null) => {
    setWalletState(w)
    setStatus(w ? 'ready' : 'none')
  }, [])

  const update = useCallback(
    async (patch: Partial<StoredWallet>) => {
      if (!wallet) return
      const next = { ...wallet, ...patch }
      await saveWallet(next)
      setWalletState(next)
    },
    [wallet],
  )

  const network: NetworkId = wallet?.network ?? 'testnet'
  const account = wallet
    ? (wallet.accounts.find((a) => a.index === wallet.activeIndex) ?? wallet.accounts[0])
    : null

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
      withActive: (fn) => {
        if (!wallet || !account) throw new Error('no wallet')
        return withAccount(wallet, account.index, fn)
      },
    }),
    [status, wallet, account, network, setWallet, update],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useWallet(): WalletState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useWallet outside WalletProvider')
  return v
}
