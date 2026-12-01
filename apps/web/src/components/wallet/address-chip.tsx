'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { shortAddress } from '@/lib/chain/account'

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-hover ${copied ? 'bg-success-muted' : ''}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className={`block font-mono text-xs ${copied ? 'text-success' : 'text-muted-foreground'}`}>
          {copied ? 'Copied' : shortAddress(value, 10, 8)}
        </span>
      </span>
      {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4 text-muted-foreground" />}
    </button>
  )
}

/** The account's address. One account has two forms of the same address; both are listed here. */
export function AddressChip({ qor1, evm }: { qor1: string; evm: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface px-2.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {shortAddress(qor1, 8, 5)}
          <Copy className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 rounded-2xl p-2">
        <CopyRow label="QoreChain address" value={qor1} />
        <CopyRow label="EVM address (same account)" value={evm} />
        <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground">Both receive to the same wallet.</p>
      </PopoverContent>
    </Popover>
  )
}
