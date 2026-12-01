'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ChevronRight, Droplets, ExternalLink, Network, Wallet } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice } from '@/features/start/ui'
import { formatAmount } from '@/lib/format'
import { qk, useStarterStatus } from '@/lib/queries'
import { IBC_CHAINS } from '@/lib/recipients'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

function Row({
  Icon,
  title,
  sub,
  onClick,
  disabled,
  external,
}: {
  Icon: typeof Droplets
  title: string
  sub: string
  onClick: () => void
  disabled?: boolean
  external?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-hover disabled:opacity-40"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{sub}</span>
      </span>
      {external ? (
        <ExternalLink className="size-4 text-muted-foreground" />
      ) : (
        <ChevronRight className="size-4 text-muted-foreground" />
      )}
    </button>
  )
}

/** Add funds: every way money comes in, in one place. */
export function AddFundsSheet({ onClose }: { onClose: () => void }) {
  const { account, network, net } = useWallet()
  const sheets = useSheets()
  const qc = useQueryClient()
  const starter = useStarterStatus()
  const [busy, setBusy] = useState(false)
  const [ibcOpen, setIbcOpen] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null)
  if (!account) return null
  const testnet = network === 'testnet'

  async function claim() {
    setBusy(true)
    setNote(null)
    const res = await fetch('/api/starter', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: account?.qor1 }),
    }).catch(() => null)
    const body = (await res?.json().catch(() => null)) as { status?: string; error?: string } | null
    if (res?.ok && body?.status === 'already')
      setNote({ tone: 'warning', text: 'This account already got its free test QOR.' })
    else if (res?.ok) setNote({ tone: 'success', text: 'Sent. It shows on Home in a few seconds.' })
    else if (body?.error === 'rate-limited')
      setNote({ tone: 'warning', text: 'Free test QOR is limited per visitor per day.' })
    else setNote({ tone: 'error', text: 'Free test QOR isn’t available right now. Use Receive instead.' })
    await qc.invalidateQueries({ queryKey: qk.balances(net.id, account?.qor1 ?? '') })
    await qc.invalidateQueries({ queryKey: qk.starter() })
    setBusy(false)
  }

  return (
    <>
      <SheetHeader title="Add funds" onClose={onClose} />
      <div className="space-y-1 px-3 pb-8">
        {testnet && (
          <Row
            Icon={Droplets}
            title="Get free test QOR"
            sub={
              starter.data?.available
                ? `${formatAmount(BigInt(starter.data.grantUqor ?? '0'), 6)} QOR from Kannuki’s starter account`
                : 'The starter account is empty right now'
            }
            onClick={claim}
            disabled={busy || !starter.data?.available}
          />
        )}
        {testnet && (
          <Row
            Icon={Droplets}
            title="QoreChain faucet"
            sub="Copies your address and opens QoreChain’s own faucet (sign in there)"
            external
            onClick={() => {
              void navigator.clipboard?.writeText(account.qor1).catch(() => undefined)
              window.open('https://dashboard.qorechain.io/faucet', '_blank', 'noopener')
              setNote({ tone: 'success', text: 'Your address is copied: paste it on the faucet page.' })
            }}
          />
        )}
        <Row
          Icon={ArrowDownLeft}
          title="Receive"
          sub="Your address and QR code, for any wallet or exchange"
          onClick={() => sheets.open('receive')}
        />
        <Row
          Icon={Wallet}
          title="Bring funds from QoreX"
          sub="QoreX signs a send into this account; its words never come here"
          onClick={() => sheets.open('qorex')}
        />
        {testnet && (
          <Row
            Icon={Network}
            title="From another chain (IBC)"
            sub="Cosmos Hub, Osmosis, Injective and more"
            onClick={() => setIbcOpen((o) => !o)}
          />
        )}
        {testnet && ibcOpen && (
          <div className="mx-3 rounded-2xl bg-surface p-4 text-sm">
            <p>
              Send to your <span className="font-mono">{account.qor1.slice(0, 12)}…</span> address over IBC
              from one of these testnets. It arrives as an IBC token.
            </p>
            <p className="mt-2 text-muted-foreground">
              {Object.values(IBC_CHAINS)
                .filter((c) => !c.expired)
                .map((c) => c.chain)
                .join(' · ')}
            </p>
            <p className="mt-2 text-warning">
              Testnet relayers are idle right now, so a transfer can wait until one runs.
            </p>
          </div>
        )}
        {note && (
          <div className="px-3 pt-3">
            <Notice tone={note.tone}>{note.text}</Notice>
          </div>
        )}
      </div>
    </>
  )
}
