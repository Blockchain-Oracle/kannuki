'use client'

import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { shortAddress } from '@/lib/chain/account'
import { NetworkLogo } from './network-logo'

function CopyRow({ label, value, evm = false }: { label: string; value: string; evm?: boolean }) {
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
      <NetworkLogo size={32} evm={evm} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className={`block font-mono text-xs ${copied ? 'text-success' : 'text-muted-foreground'}`}>
          {copied ? 'Copied' : shortAddress(value)}
        </span>
      </span>
      {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4 text-muted-foreground" />}
    </button>
  )
}

/** The account's address. One account has two forms of the same address; both are listed here. */
export function AddressChip({ qor1, evm, short = false }: { qor1: string; evm: string; short?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-surface pr-2.5 pl-1 font-mono text-xs whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground"
        >
          <NetworkLogo size={18} />
          {short ? shortAddress(qor1, 6, 4) : shortAddress(qor1)}
          <Copy className="size-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 rounded-2xl p-2">
        <CopyRow label="QoreChain" value={qor1} />
        <CopyRow label="QoreChain EVM" value={evm} evm />
        <p className="px-3 pt-2 pb-1 text-xs text-muted-foreground">Both receive to the same wallet.</p>
      </PopoverContent>
    </Popover>
  )
}
