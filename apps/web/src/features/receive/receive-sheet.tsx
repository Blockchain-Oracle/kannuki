'use client'

/**
 * Receive, as the reference's "Receiving address" page: one row per address form with the network's logo, copy (the row
 * turns green, "Address copied") and a QR button that opens the QR with QoreChain's logo in its centre.
 */
import { Check, Copy, QrCode, Share } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { Qr } from '@/components/wallet/qr'
import { shortAddress } from '@/lib/chain/account'
import { useWallet } from '@/lib/wallet/wallet-context'

interface Form {
  id: 'qor1' | 'evm'
  name: string
  tag?: string
  address: string
}

function useCopy(): [string | null, (value: string) => Promise<void>] {
  const [copied, setCopied] = useState<string | null>(null)
  return [
    copied,
    async (value) => {
      await navigator.clipboard.writeText(value)
      setCopied(value)
      setTimeout(() => setCopied((c) => (c === value ? null : c)), 1600)
    },
  ]
}

/** The full address on two even lines; the characters people check (first 10, last 6) stand out. */
function AddressLines({ address }: { address: string }) {
  const half = Math.ceil(address.length / 2)
  const lines = [address.slice(0, half), address.slice(half)]
  return (
    <p className="mt-5 text-center font-mono text-[15px] leading-relaxed">
      {lines.map((line, i) => {
        const strong = i === 0 ? line.slice(0, 10) : line.slice(-6)
        const rest = i === 0 ? line.slice(10) : line.slice(0, -6)
        return (
          <span key={line} className="block">
            {i === 0 && <span className="font-semibold text-foreground">{strong}</span>}
            <span className="text-muted-foreground">{rest}</span>
            {i === 1 && <span className="font-semibold text-foreground">{strong}</span>}
          </span>
        )
      })}
    </p>
  )
}

export function ReceiveSheet({ onClose }: { onClose: () => void }) {
  const { account, network } = useWallet()
  const [open, setOpen] = useState<Form | null>(null)
  const [copied, copy] = useCopy()
  if (!account) return null
  const forms: Form[] = [
    { id: 'qor1', name: 'QoreChain', address: account.qor1 },
    { id: 'evm', name: 'QoreChain EVM', tag: 'Same account', address: account.evm },
  ]
  const testnet = network !== 'mainnet'

  if (open) {
    const isCopied = copied === open.address
    return (
      <>
        <SheetHeader title={open.name} onBack={() => setOpen(null)} onClose={onClose} />
        <div className="flex flex-1 flex-col items-center px-5 pb-8">
          <p className="mt-2 font-semibold">{account.name}</p>
          <p className="mb-5 text-sm text-muted-foreground">
            {open.name}
            {testnet ? ' · Testnet' : ''}
          </p>
          <Qr
            value={open.address}
            size={232}
            label={`${account.name}, ${open.name} address`}
            logo="/tokens/qor.png"
          />
          <AddressLines address={open.address} />
          <div className="mt-auto w-full space-y-3 pt-8 lg:mt-8 lg:pt-0">
            <button
              type="button"
              onClick={() => void copy(open.address)}
              className={`flex h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold transition-colors ${isCopied ? 'bg-success-muted text-success' : 'bg-primary text-primary-foreground'}`}
            >
              {isCopied ? <Check className="size-5" /> : <Copy className="size-5" />}
              {isCopied ? 'Address copied' : 'Copy address'}
            </button>
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                type="button"
                onClick={() =>
                  void navigator.share({ title: `${account.name} on ${open.name}`, text: open.address })
                }
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-surface text-[17px] font-semibold hover:bg-surface-2"
              >
                <Share className="size-5" /> Share
              </button>
            )}
            <p className="text-center text-xs text-muted-foreground">
              Only send QoreChain {testnet ? 'testnet ' : ''}assets to this address.
            </p>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <SheetHeader title="Receiving address" onClose={onClose} />
      <ul className="px-3 pb-6">
        {forms.map((f) => {
          const isCopied = copied === f.address
          return (
            <li
              key={f.id}
              className={`group flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors ${isCopied ? 'bg-success-muted' : 'hover:bg-hover'}`}
            >
              <NetworkLogo size={40} evm={f.id === 'evm'} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold whitespace-nowrap">
                  {f.name}
                  {f.tag && (
                    <span className="hidden rounded-md sm:inline bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {f.tag}
                    </span>
                  )}
                </p>
                <p
                  className={`font-mono text-[13px] transition-colors ${isCopied ? 'font-sans font-medium text-success' : 'text-muted-foreground group-hover:text-link'}`}
                >
                  {isCopied ? 'Address copied' : shortAddress(f.address)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copy(f.address)}
                aria-label={`Copy ${f.name} address`}
                className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"
              >
                {isCopied ? <Check className="size-5 text-success" /> : <Copy className="size-5" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(f)}
                aria-label={`Show ${f.name} QR code`}
                className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground"
              >
                <QrCode className="size-5" />
              </button>
            </li>
          )
        })}
      </ul>
      <p className="px-6 pt-1 pb-8 text-center text-sm text-muted-foreground">
        Both are the same {testnet ? 'testnet ' : ''}account. Anything sent to either lands in this wallet.
      </p>
    </>
  )
}
