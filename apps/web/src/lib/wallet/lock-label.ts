'use client'

import { useWallet } from './wallet-context'

/**
 * Buttons name the lock that will actually open: "Approve with Face ID" on a passkey wallet, plain "Approve" on a wallet
 * locked to this browser (it opens without a prompt).
 */
export function useWithLock(): (verb: string) => string {
  const { wallet } = useWallet()
  const passkey = wallet?.lock.kind === 'passkey'
  return (verb) => (passkey ? `${verb} with Face ID` : verb)
}
