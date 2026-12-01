'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Qr } from '@/components/wallet/qr'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Receive: the account's address as a QR, both forms (same account), copy with inline feedback. */
export function ReceiveSheet({ onClose }: { onClose: () => void }) {
  const { account, network } = useWallet()
  const [form, setForm] = useState<'qor1' | 'evm'>('qor1')
  const [copied, setCopied] = useState(false)
  if (!account) return null
  const address = form === 'qor1' ? account.qor1 : account.evm
  return (
    <>
      <SheetHeader title="Receive" onClose={onClose} />
      <div className="flex flex-col items-center px-5 pb-8">
        <div className="mb-5 inline-flex rounded-full bg-surface p-1 text-sm font-semibold">
          {(['qor1', 'evm'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setForm(f)}
              className={`rounded-full px-4 py-1.5 transition-colors ${form === f ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
            >
              {f === 'qor1' ? 'QoreChain' : 'EVM'}
            </button>
          ))}
        </div>
        <Qr value={address} size={220} label={`${account.name} address`} />
        <p className="mt-5 max-w-[320px] text-center font-mono text-[13px] break-all">{address}</p>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(address)
            setCopied(true)
            setTimeout(() => setCopied(false), 1600)
          }}
          className={`mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors ${copied ? 'bg-success-muted text-success' : 'bg-surface hover:bg-surface-2'}`}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? 'Address copied' : 'Copy address'}
        </button>
        <p className="mt-6 max-w-[340px] text-center text-sm text-muted-foreground">
          Both addresses are the same {network === 'mainnet' ? 'mainnet' : 'testnet'} account. Send QOR or any
          QoreChain token to either.
        </p>
      </div>
    </>
  )
}
