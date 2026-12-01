/**
 * Sign and send native QoreChain transactions from a Kannuki account. Hybrid (both keys) for everything except the
 * very first transaction, key two's registration, which the chain accepts with the classical signature alone.
 * Fees are fixed per message type (network.ts GAS). The hybrid sign-bytes form is asked of each network once and
 * cached (testnet runs v2; mainnet is checked, not assumed).
 *
 * Safety rules (from the stage review):
 *   - the tx hash is computed before broadcasting, so a timeout or a second node's "already in mempool" is followed by
 *     waiting for that hash, never by signing again;
 *   - one submission at a time per account, across tabs (Web Locks), so sequences never collide.
 */
import {
  type EncodeObject,
  EthNativeSigner,
  resolveSignBytesVersion,
  type SignBytesVersion,
  sha256Hex,
  type UnifiedAccount,
} from '@qorechain/sdk'
import { type ChainRefusal, classifyRefusal, parseChainError, refusalFrom } from './errors'
import { feeFor, type Network } from './network'
import { registry } from './registry'
import { ChainHttpError, restGetOrNull, restPost } from './rest'
import { hasRemoteKey, signSplit } from './split-sign'

export type TxPhase = 'signing' | 'broadcasting' | 'waiting'

export type TxOutcome =
  | { status: 'included'; hash: string; height: number; gasUsed: number }
  | { status: 'refused'; hash: string | null; refusal: ChainRefusal }
  | { status: 'failed'; hash: string; height: number; refusal: ChainRefusal }
  | { status: 'unknown'; hash: string }

export interface SendOptions {
  /** Gas limit for the whole transaction (sum of its messages' entries in network.ts GAS). */
  gas: number
  /** `classical` only for key two's registration. */
  mode?: 'hybrid' | 'classical'
  memo?: string
  onPhase?: (phase: TxPhase, hash?: string) => void
  /** How long to wait for inclusion before answering `unknown`. */
  waitMs?: number
}

interface AuthAccountBody {
  account?: {
    base_account?: { account_number?: string; sequence?: string }
    account_number?: string
    sequence?: string
  }
}

/** Account number and sequence; `null` while the account has never received anything. */
export async function accountSequence(
  net: Network,
  address: string,
): Promise<{ accountNumber: bigint; sequence: bigint } | null> {
  const body = await restGetOrNull<AuthAccountBody>(net, `/cosmos/auth/v1beta1/accounts/${address}`)
  if (!body?.account) return null
  const a = body.account.base_account ?? body.account
  return { accountNumber: BigInt(a.account_number ?? '0'), sequence: BigInt(a.sequence ?? '0') }
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

const signBytesByChain = new Map<string, Promise<SignBytesVersion>>()

/** The hybrid sign-bytes form this network expects, asked once per page load. */
export function signBytesFor(net: Network): Promise<SignBytesVersion> {
  let v = signBytesByChain.get(net.chainId)
  if (!v) {
    v = resolveSignBytesVersion({ chainId: net.chainId, rest: net.rest[0], signBytesVersion: 'auto' }).catch(
      (e) => {
        signBytesByChain.delete(net.chainId)
        throw e
      },
    )
    signBytesByChain.set(net.chainId, v)
  }
  return v
}

/** Build and sign the raw transaction bytes, and the hash the chain will know them by. */
export async function signTx(
  net: Network,
  account: UnifiedAccount,
  messages: readonly EncodeObject[],
  seq: { accountNumber: bigint; sequence: bigint },
  opts: Pick<SendOptions, 'gas' | 'mode' | 'memo'>,
): Promise<{ raw: Uint8Array; hash: string }> {
  const mode = opts.mode ?? 'hybrid'
  const version = mode === 'hybrid' ? await signBytesFor(net) : undefined
  // Key two on the paired phone: build here, let the phone sign with key two, finish here.
  if (mode === 'hybrid' && version && hasRemoteKey(account)) {
    const raw = await signSplit(account, {
      chainId: net.chainId,
      version,
      accountNumber: seq.accountNumber,
      sequence: seq.sequence,
      messages,
      gas: opts.gas,
      memo: opts.memo ?? '',
    })
    return { raw, hash: sha256Hex(raw).replace(/^0x/i, '').toUpperCase() }
  }
  const signer = new EthNativeSigner(account, {
    signMode: mode,
    signBytesVersion: version,
    registry: registry(),
  })
  const { txRawBytes } = signer.sign({
    chainId: net.chainId,
    accountNumber: seq.accountNumber,
    sequence: seq.sequence,
    messages,
    fee: feeFor(opts.gas),
    memo: opts.memo ?? '',
    signBytesVersion: version,
  })
  return { raw: txRawBytes, hash: sha256Hex(txRawBytes).replace(/^0x/i, '').toUpperCase() }
}

/** Run `fn` while holding this account's submission lock (all tabs of this browser). */
async function withAccountLock<T>(address: string, fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks
  if (!locks) return fn()
  return locks.request(`kannuki-tx:${address}`, fn) as Promise<T>
}

interface BroadcastBody {
  tx_response?: { txhash: string; code: number; codespace?: string; raw_log?: string }
}

interface TxBody {
  tx_response?: {
    txhash: string
    code: number
    codespace?: string
    raw_log?: string
    height: string
    gas_used: string
  }
}

/** Wait until a transaction is in a block (or the wait runs out). */
export async function waitForTx(net: Network, hash: string, waitMs = 45_000): Promise<TxOutcome> {
  const until = Date.now() + waitMs
  while (Date.now() < until) {
    const body = await restGetOrNull<TxBody>(net, `/cosmos/tx/v1beta1/txs/${hash}`).catch(() => null)
    const r = body?.tx_response
    if (r) {
      if (r.code === 0)
        return { status: 'included', hash, height: Number(r.height), gasUsed: Number(r.gas_used) }
      return {
        status: 'failed',
        hash,
        height: Number(r.height),
        refusal: refusalFrom(r.codespace ?? '', r.code, r.raw_log ?? ''),
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
  return { status: 'unknown', hash }
}

/**
 * Sign, broadcast and wait. A refusal at CheckTx (no block, no fee) comes back as `refused` with its condition;
 * a stale sequence is refetched and the transaction re-signed once (only when the chain refused it at CheckTx, so
 * the first one can't also land).
 */
export function signAndSend(
  net: Network,
  account: UnifiedAccount,
  messages: readonly EncodeObject[],
  opts: SendOptions,
): Promise<TxOutcome> {
  return withAccountLock(account.cosmos, async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const seq = await accountSequence(net, account.cosmos)
      if (!seq) {
        return {
          status: 'refused',
          hash: null,
          refusal: refusalFrom('sdk', 5, 'account has no funds yet (no fee)'),
        }
      }
      opts.onPhase?.('signing')
      const { raw, hash } = await signTx(net, account, messages, seq, opts)
      opts.onPhase?.('broadcasting', hash)
      let res: BroadcastBody | null = null
      try {
        res = await restPost<BroadcastBody>(net, '/cosmos/tx/v1beta1/txs', {
          tx_bytes: toBase64(raw),
          mode: 'BROADCAST_MODE_SYNC',
        })
      } catch (error) {
        if (error instanceof ChainHttpError && error.status >= 400 && error.status < 500) {
          const parsed = parseChainError(JSON.stringify(error.body ?? ''))
          if (parsed)
            return { status: 'refused', hash: null, refusal: refusalFrom(parsed.codespace, parsed.code) }
        }
        // Timeout or no answer: the tx may still be in a mempool. Follow its hash; never sign it again.
        opts.onPhase?.('waiting', hash)
        return waitForTx(net, hash, opts.waitMs)
      }
      const r = res?.tx_response
      if (r && r.code !== 0) {
        // 19 = already in the mempool (a retried broadcast): the first copy is on its way.
        if ((r.codespace ?? 'sdk') === 'sdk' && r.code === 19) {
          opts.onPhase?.('waiting', hash)
          return waitForTx(net, hash, opts.waitMs)
        }
        const condition = classifyRefusal(r.codespace ?? '', r.code, r.raw_log ?? '')
        if (condition === 'sequence-mismatch' && attempt === 0) continue
        return { status: 'refused', hash, refusal: refusalFrom(r.codespace ?? '', r.code, r.raw_log ?? '') }
      }
      opts.onPhase?.('waiting', hash)
      return waitForTx(net, hash, opts.waitMs)
    }
    return { status: 'refused', hash: null, refusal: refusalFrom('sdk', 32, 'sequence changed twice') }
  })
}

/**
 * Ask the chain whether it would accept this transaction, without sending it (no block, no fee). Used to show the
 * chain's own refusal of a stolen seed phrase on "Try to rob me" and "Test your protection".
 */
export async function simulateTx(
  net: Network,
  account: UnifiedAccount,
  messages: readonly EncodeObject[],
  opts: Pick<SendOptions, 'gas' | 'mode'>,
): Promise<{ accepted: true; gasUsed: number } | { accepted: false; refusal: ChainRefusal }> {
  const seq = await accountSequence(net, account.cosmos)
  if (!seq) return { accepted: false, refusal: refusalFrom('sdk', 5, 'account has no funds yet') }
  const { raw } = await signTx(net, account, messages, seq, opts)
  try {
    const body = await restPost<{ gas_info?: { gas_used: string } }>(net, '/cosmos/tx/v1beta1/simulate', {
      tx_bytes: toBase64(raw),
    })
    return { accepted: true, gasUsed: Number(body.gas_info?.gas_used ?? 0) }
  } catch (error) {
    if (error instanceof ChainHttpError) {
      const text = JSON.stringify(error.body ?? '')
      const parsed = parseChainError(text)
      return {
        accepted: false,
        refusal: parsed ? refusalFrom(parsed.codespace, parsed.code, text) : refusalFrom('', 0, text),
      }
    }
    throw error
  }
}
