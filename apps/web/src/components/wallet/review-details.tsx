'use client'

/**
 * A review's technical details (Settings → Transactions opens them by default): both signatures the chain will check,
 * the account's sequence, the gas limit, every message in plain words decoded from the bytes that get signed (the
 * decoder the paired phone uses), and QoreChain's own read-back of the same messages (`textual_sign_doc`).
 */
import type { EncodeObject } from '@qorechain/sdk'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { describeMsgs } from '@/lib/chain/describe'
import { readbackFor } from '@/lib/chain/readback'
import { registry } from '@/lib/chain/registry'
import { accountSequence } from '@/lib/chain/tx'
import { usePrefs } from '@/lib/prefs'
import { useWallet } from '@/lib/wallet/wallet-context'

export function ReviewDetails({
  gas,
  msgs,
  lines,
}: {
  gas: number
  /** The exact messages that will be signed, when the review already has them. */
  msgs?: EncodeObject[]
  /** Kannuki's own sentences, when the messages are only built at approval. */
  lines?: string[]
}) {
  const [prefs] = usePrefs()
  const [open, setOpen] = useState(prefs.showDetails)
  const { net, account, wallet } = useWallet()
  const seq = useQuery({
    queryKey: ['sequence', net.id, account?.qor1],
    queryFn: () => accountSequence(net, account?.qor1 ?? ''),
    enabled: open && Boolean(account),
  })
  const described = useMemo(() => {
    if (!msgs) return lines ?? []
    try {
      return describeMsgs(msgs)
    } catch {
      return lines ?? []
    }
  }, [msgs, lines])
  // A fingerprint of the exact bytes, so one request's read-back is never shown under another that reads alike.
  const fingerprint = useMemo(() => {
    try {
      return (msgs ?? [])
        .map(
          (m) =>
            `${m.typeUrl}:${Array.from(registry().encodeAsAny(m).value, (b) => b.toString(16)).join('')}`,
        )
        .join('|')
    } catch {
      return 'unreadable'
    }
  }, [msgs])
  // The chain's own rendering of these messages: a second opinion beside ours. Shown only when it answers.
  const readback = useQuery({
    queryKey: ['readback', net.id, account?.qor1, gas, fingerprint, described.join('|')],
    queryFn: () => readbackFor(net, account?.qor1 ?? '', msgs ?? [], gas),
    enabled: open && Boolean(account) && Boolean(msgs?.length),
    staleTime: 20_000,
    retry: false,
  })
  const screens = (readback.data ?? []).filter(
    (s) => !s.expert && !['Chain id', 'Account number', 'Sequence'].includes(s.title),
  )
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-1 py-2 text-sm font-semibold text-muted-foreground"
      >
        Details
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="divide-y rounded-2xl bg-surface text-sm">
          <div className="flex justify-between gap-4 p-3">
            <span className="text-muted-foreground">Signatures</span>
            <span className="text-right">
              eth_secp256k1 (12 words)
              <span className="block">
                ML-DSA-87 ({wallet?.phone ? 'your second key, on your phone' : 'your second key'})
              </span>
            </span>
          </div>
          <div className="flex justify-between gap-4 p-3">
            <span className="text-muted-foreground">Sequence</span>
            <span className="tabular">
              {seq.data
                ? `${seq.data.sequence} (account ${seq.data.accountNumber})`
                : seq.isLoading
                  ? '…'
                  : 'new account'}
            </span>
          </div>
          <div className="flex justify-between gap-4 p-3">
            <span className="text-muted-foreground">Gas limit</span>
            <span className="tabular">{gas.toLocaleString('en-US')}</span>
          </div>
          <div className="p-3">
            <span className="text-muted-foreground">Messages</span>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5">
              {described.map((l, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: messages in their transaction order
                <li key={i}>{l}</li>
              ))}
            </ol>
          </div>
          {msgs?.length ? (
            <div className="p-3">
              <span className="text-muted-foreground">What QoreChain reads</span>
              {readback.isLoading ? (
                <p className="mt-1 text-muted-foreground">Asking the chain…</p>
              ) : screens.length ? (
                <dl className="mt-1 space-y-0.5 font-mono text-xs">
                  {screens.map((s, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the chain's screens, in its order
                    <div key={i} style={{ paddingLeft: s.indent * 10 }} className="break-all">
                      {s.title && <dt className="inline text-muted-foreground">{s.title}: </dt>}
                      <dd className="inline">{s.content}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  The chain didn’t answer in time (or this account isn’t on chain yet). Ours is above.
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
