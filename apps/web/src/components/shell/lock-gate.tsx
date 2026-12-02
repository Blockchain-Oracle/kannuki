'use client'

/**
 * "Ask Face ID to open" (Settings → Security, off by default): before the wallet shows, the lock opens once per browser
 * session. Opening it proves the person holds the passkey (or this browser's lock); nothing is signed.
 */
import { useState, useSyncExternalStore } from 'react'
import { FundArt } from '@/components/brand/fund-art'
import { Logo } from '@/components/brand/gate-mark'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { PasskeyError } from '@/lib/keys/passkey'
import { openLock } from '@/lib/keys/session'
import { usePrefs } from '@/lib/prefs'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

export const UNLOCKED_KEY = 'kannuki:unlocked'
const subs = new Set<() => void>()
/** The unlock belongs to one wallet (its creation time is its identity here): a replaced or restored wallet asks again. */
export const walletId = (w: { createdAt: string }) => w.createdAt
export function markUnlocked(w: { createdAt: string }) {
  sessionStorage.setItem(UNLOCKED_KEY, walletId(w))
  for (const s of subs) s()
}

/** Lock the wallet now (menu → Lock); it asks again on the next view. */
export function lockNow() {
  sessionStorage.removeItem(UNLOCKED_KEY)
  for (const s of subs) s()
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const { wallet, lookOnly } = useWallet()
  const [prefs] = usePrefs()
  const withLock = useWithLock()
  const unlockedFor = useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => sessionStorage.getItem(UNLOCKED_KEY),
    () => null,
  )
  const open = Boolean(wallet) && unlockedFor === (wallet ? walletId(wallet) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!prefs.lockOnOpen || !wallet || lookOnly || open) return <>{children}</>
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col items-center justify-center px-6 text-center">
      <Logo />
      <FundArt className="mt-10 h-28 w-36" />
      <h1 className="mt-6 font-display text-[36px] leading-none">Kannuki is locked</h1>
      <p className="mt-3 text-muted-foreground">
        {wallet.lock.kind === 'passkey'
          ? 'Open it with Face ID or your fingerprint to see your wallet.'
          : 'This browser holds the lock: open it to see your wallet.'}
      </p>
      <div className="mt-8 w-full space-y-3">
        {error && <Notice tone="warning">{error}</Notice>}
        <PrimaryButton
          busy={busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await openLock(wallet)
              markUnlocked(wallet)
            } catch (e) {
              setError(
                e instanceof PasskeyError && e.kind === 'cancelled'
                  ? 'Face ID was closed. Try again when ready.'
                  : 'The lock didn’t open. Try again.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          {wallet.lock.kind === 'passkey' ? withLock('Open') : 'Open the wallet'}
        </PrimaryButton>
      </div>
    </main>
  )
}
