/**
 * Where the wallet lives: one IndexedDB record per browser (idb-keyval). It holds the sealed secrets, the browser
 * sealing key when there is no passkey PRF (a non-extractable CryptoKey, stored as is), and the public account list.
 * Nothing in it can move money on its own.
 */
import { createStore, del, get, set } from 'idb-keyval'
import type { NetworkId } from '../chain/network'
import type { SealedSecrets } from './seal'

export interface StoredAccount {
  index: number
  name: string
  qor1: string
  evm: string
  /** Key two's public key (hex, public data): compared with the chain's record to show "Protected". */
  pqPublicKeyHex: string
  /** A lock change hasn't reached this account yet: it still signs with the previous backup code's key two. */
  onPreviousCode?: boolean
  /**
   * During a lock change: the networks where this account already has the new key two on chain, and that key's
   * public half. The same account can be registered on testnet and on mainnet, and each has its own record, so each
   * is moved on its own; the previous backup code stays sealed until every one of them has moved.
   */
  movedOn?: NetworkId[]
  nextPqPublicKeyHex?: string
}

export interface StoredWallet {
  v: 1
  createdAt: string
  lock: SealedSecrets
  /** Only for "Locked to this browser". */
  browserKey?: CryptoKey
  accounts: StoredAccount[]
  activeIndex: number
  network: NetworkId
  /** Set once the 12 words and backup code were shown and checked (mainnet needs it). */
  backupSavedAt?: string
  /** Key two lives on a paired phone: this device keeps the 12 words, the phone approves with Face ID. */
  phone?: { channel: string; key: string; pairedAt: string }
}

/** Stands in for the backup code in this device's sealed secrets once key two has moved to the phone. */
export const KEY_TWO_ON_PHONE = 'ON-PHONE'

const store = () => createStore('kannuki', 'wallet')
const KEY = 'wallet:v1'

export function loadWallet(): Promise<StoredWallet | undefined> {
  return get<StoredWallet>(KEY, store())
}

/**
 * Every tab (and every page of the extension) hears each save and reloads: a tab that kept working from an old copy
 * could sign with a key the wallet has since replaced, or write that old copy back over a finished lock change.
 */
const CHANNEL = 'kannuki:wallet'
function announce() {
  try {
    const c = new BroadcastChannel(CHANNEL)
    c.postMessage('saved')
    c.close()
  } catch {
    // No BroadcastChannel here: the next load reads the stored wallet anyway.
  }
}
export function onWalletSaved(fn: () => void): () => void {
  try {
    const c = new BroadcastChannel(CHANNEL)
    c.onmessage = () => fn()
    return () => c.close()
  } catch {
    return () => {}
  }
}

/** One writer at a time across tabs, for a change that reads the stored wallet and writes it back. */
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  return locks ? (locks.request('kannuki:wallet', fn) as Promise<T>) : fn()
}

export async function saveWallet(wallet: StoredWallet): Promise<void> {
  await set(KEY, wallet, store())
  announce()
  // Ask the browser not to evict the wallet under storage pressure (Safari evicts script storage after 7 days
  // without a visit unless the site is installed or persistence is granted).
  await navigator.storage?.persist?.().catch(() => false)
}

export async function deleteWallet(): Promise<void> {
  await del(KEY, store())
  announce()
}
