'use client'

import { useEffect, useState } from 'react'
import { useWallet } from './wallet-context'

/**
 * What this device calls its own lock, in the words its owner already uses. Passkeys open with whatever the device
 * has; these are only the names on the screen. Two forms: the one that follows "with" ("with your fingerprint",
 * "with Touch ID") and the bare noun that follows "your" or "no" ("your fingerprint", "no Touch ID prompt").
 */
const NAMES = {
  apple: ['Face ID', 'Face ID'],
  mac: ['Touch ID', 'Touch ID'],
  android: ['your fingerprint', 'fingerprint'],
  windows: ['Windows Hello', 'Windows Hello'],
  other: ['your passkey', 'passkey'],
} as const

function device(): keyof typeof NAMES {
  if (typeof navigator === 'undefined') return 'apple'
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return 'apple'
  if (/Android/.test(ua)) return 'android'
  if (/Macintosh|Mac OS X/.test(ua)) return 'mac'
  if (/Windows/.test(ua)) return 'windows'
  return 'other'
}

/** "Face ID", "Touch ID", "your fingerprint", "Windows Hello" or "your passkey". For text made after a tap. */
export const lockName = (): string => NAMES[device()][0]
/** The same without "your": "fingerprint", "passkey". */
export const lockNoun = (): string => NAMES[device()][1]

/** The same names, safe to render: "Face ID" on the server and the first paint, the device's own word after. */
export function useLockName(): string {
  const [name, setName] = useState<string>(NAMES.apple[0])
  useEffect(() => setName(lockName()), [])
  return name
}
export function useLockNoun(): string {
  const [name, setName] = useState<string>(NAMES.apple[1])
  useEffect(() => setName(lockNoun()), [])
  return name
}

/** The lock's name inside a sentence: `with <Lock />`, `your <Lock noun />`. */
export function Lock({ noun = false }: { noun?: boolean }) {
  const name = useLockName()
  const bare = useLockNoun()
  return <>{noun ? bare : name}</>
}

/**
 * A sentence written with "Face ID" in it, in this device's words. "your Face ID" keeps one "your"; a name that lands
 * at the start of a sentence gets its capital.
 */
export function nameLock(text: string): string {
  if (!text.includes('Face ID')) return text
  return text
    .replace(/your Face ID/g, `your ${lockNoun()}`)
    .replace(/Face ID/g, lockName())
    .replace(/(^|[.!?:]\s+)([a-z])/g, (_, lead: string, c: string) => lead + c.toUpperCase())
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
