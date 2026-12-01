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
}

const store = () => createStore('kannuki', 'wallet')
const KEY = 'wallet:v1'

export function loadWallet(): Promise<StoredWallet | undefined> {
  return get<StoredWallet>(KEY, store())
}

export async function saveWallet(wallet: StoredWallet): Promise<void> {
  await set(KEY, wallet, store())
  // Ask the browser not to evict the wallet under storage pressure (Safari evicts script storage after 7 days
  // without a visit unless the site is installed or persistence is granted).
  await navigator.storage?.persist?.().catch(() => false)
}

export function deleteWallet(): Promise<void> {
  return del(KEY, store())
}
