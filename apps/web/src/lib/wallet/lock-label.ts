'use client'

import { useEffect, useState } from 'react'
import { useWallet } from './wallet-context'

/**
 * What this device calls its own lock, in the words its owner already uses. Passkeys open with whatever the device
 * has; this is only the name on the button.
 */
export function lockName(): string {
  if (typeof navigator === 'undefined') return 'Face ID'
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return 'Face ID'
  if (/Android/.test(ua)) return 'your fingerprint'
  if (/Macintosh|Mac OS X/.test(ua)) return 'Touch ID'
  if (/Windows/.test(ua)) return 'Windows Hello'
  return 'your passkey'
}

/** The same name, safe to render: "Face ID" on the server and the first paint, the device's own word after. */
export function useLockName(): string {
  const [name, setName] = useState('Face ID')
  useEffect(() => setName(lockName()), [])
  return name
}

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
