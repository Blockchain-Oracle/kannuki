'use client'

/**
 * A review's technical details (Settings → Transactions opens them by default): the account's sequence, the gas
 * limit, both signatures the chain will check, and every message in plain words, decoded from the same bytes that get
 * signed (the decoder the paired phone uses).
 */
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { describeMsgs } from '@/lib/chain/describe'
import { accountSequence } from '@/lib/chain/tx'
import { usePrefs } from '@/lib/prefs'
import { useWallet } from '@/lib/wallet/wallet-context'

export function ReviewDetails({
  gas,
  msgs,
  lines,
}: {
  gas: number
  msgs?: { typeUrl: string; value: unknown }[]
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
                ML-DSA-87 ({wallet?.phone ? 'key two, on your phone' : 'key two'})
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
        </div>
      )}
    </div>
  )
}
