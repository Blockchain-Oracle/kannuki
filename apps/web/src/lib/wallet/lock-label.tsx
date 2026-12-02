'use client'

import { useLockName } from './lock-name'
import { useWallet } from './wallet-context'

export { Lock, lockName, lockNoun, nameLock, useLockName, useLockNoun } from './lock-name'

/**
 * Buttons name the lock that will actually open: "Approve with Face ID" on a passkey wallet, plain "Approve" on a
 * wallet locked to this browser (it opens without a prompt).
 */
export function useWithLock(): (verb: string) => string {
  const { wallet } = useWallet()
  const name = useLockName()
  const passkey = wallet?.lock.kind === 'passkey'
  return (verb) => (passkey ? `${verb} with ${name}` : verb)
}
