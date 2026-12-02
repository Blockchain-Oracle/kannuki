'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ChevronRight, Clock, Copy, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { SheetHeader } from '@/components/shell/sheet-header'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { Notice } from '@/features/start/ui'
import { formatAmount } from '@/lib/format'
import { qk, useStarterStatus } from '@/lib/queries'
import { IBC_CHAINS } from '@/lib/recipients'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Logo file per address prefix (public/tokens, from the Cosmos chain registry). */
const CHAIN_LOGO: Record<string, string> = {
  cosmos: 'atom',
  osmo: 'osmo',
  inj: 'inj',
  akash: 'akt',
  celestia: 'tia',
  testcore: 'core',
  dydx: 'dydx',
  fetch: 'fet',
  allo: 'allo',
  ixo: 'ixo',
}

/** A real logo in the row's 40 px slot (or several, overlapped, for "many chains"). */
function Logos({ srcs }: { srcs: string[] }) {
  return (
    <span className="relative flex size-10 shrink-0 items-center justify-center">
      {srcs.length === 1 ? (
        // biome-ignore lint/performance/noImgElement: small local logo
        <img src={srcs[0]} alt="" width={40} height={40} className="size-10 rounded-full" />
      ) : (
        // Three marks as one tidy cluster inside the slot: one on top, two beneath.
        srcs.slice(0, 3).map((src, i) => (
          // biome-ignore lint/performance/noImgElement: small local logos
          <img
            key={src}
            src={src}
            alt=""
            width={22}
            height={22}
            className="absolute size-[22px] rounded-full bg-white ring-2 ring-background"
            style={
              [
                { left: 9, top: 0 },
                { left: 0, top: 17 },
                { left: 18, top: 17 },
              ][i]
            }
          />
        ))
      )}
    </span>
  )
}

function Row({
  media,
  title,
  sub,
  onClick,
  disabled,
  external,
}: {
  media: React.ReactNode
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
      className="flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-hover disabled:opacity-60"
    >
      {media}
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

  // The row that works goes first: while Kannuki's starter account is empty, QoreChain's faucet leads.
  const starterRow = testnet && (
    <Row
      media={
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2">
          <GateMark className="size-5" />
        </span>
      }
      title="Get free test QOR"
      sub={
        starter.data?.available
          ? `${formatAmount(BigInt(starter.data.grantUqor ?? '0'), 6)} QOR from Kannuki’s starter account`
          : 'The starter account is empty right now'
      }
      onClick={claim}
      disabled={busy || !starter.data?.available}
    />
  )
  const faucetRow = testnet && (
    <Row
      media={<Logos srcs={['/tokens/qor.png']} />}
      title="QoreChain faucet"
      sub="Copies your address and opens QoreChain’s own faucet (sign in there)"
      external
      onClick={async () => {
        // Open first (inside the tap), then say honestly whether the copy worked.
        window.open('https://dashboard.qorechain.io/faucet', '_blank', 'noopener')
        const copied = await navigator.clipboard
          ?.writeText(account.qor1)
          .then(() => true)
          .catch(() => false)
        setNote(
          copied
            ? { tone: 'success', text: 'Your address is copied: paste it on the faucet page.' }
            : { tone: 'warning', text: `Copy this address onto the faucet page: ${account.qor1}` },
        )
      }}
    />
  )

  return (
    <>
      <SheetHeader title="Add funds" onClose={onClose} />
      <div className="space-y-1 px-3 pb-8">
        {starter.data?.available === false ? faucetRow : starterRow}
        {starter.data?.available === false ? starterRow : faucetRow}
        <Row
          media={
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2">
              <ArrowDownLeft className="size-5" />
            </span>
          }
          title="Receive"
          sub="Your address and QR code, for any wallet or exchange"
          onClick={() => sheets.open('receive')}
        />
        <Row
          media={<Logos srcs={['/tokens/qorex.png']} />}
          title="Bring funds from QoreX"
          sub="QoreChain’s own wallet sends it here in one approval"
          onClick={() => sheets.open('qorex')}
        />
        {testnet && (
          <Row
            media={<Logos srcs={['/tokens/atom.png', '/tokens/osmo.png', '/tokens/inj.png']} />}
            title="From another chain (IBC)"
            sub={`Cosmos Hub, Osmosis and ${Object.values(IBC_CHAINS).filter((c) => !c.expired).length - 2} more`}
            onClick={() => setIbcOpen((o) => !o)}
          />
        )}
        {testnet && ibcOpen && (
          <div className="mx-3 rounded-3xl bg-surface p-4">
            <p className="text-sm text-muted-foreground">Send to your address from any of these testnets.</p>
            <button
              type="button"
              onClick={async () => {
                const copied = await navigator.clipboard
                  ?.writeText(account.qor1)
                  .then(() => true)
                  .catch(() => false)
                setNote(
                  copied
                    ? { tone: 'success', text: 'Address copied.' }
                    : { tone: 'warning', text: `Copy this address: ${account.qor1}` },
                )
              }}
              className="mt-3 flex h-12 w-full items-center gap-2.5 rounded-full bg-background pr-1.5 pl-3 text-left transition-colors hover:bg-hover"
            >
              <NetworkLogo size={24} />
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                {account.qor1.slice(0, 14)}…{account.qor1.slice(-10)}
              </span>
              <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground">
                <Copy className="size-3.5" /> Copy
              </span>
            </button>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(IBC_CHAINS)
                .filter(([, c]) => !c.expired)
                .map(([prefix, c]) => (
                  <li
                    key={prefix}
                    className="inline-flex items-center gap-1.5 rounded-full bg-background py-1 pr-2.5 pl-1 text-[13px] font-medium"
                  >
                    {/* biome-ignore lint/performance/noImgElement: small local logo */}
                    <img
                      src={`/tokens/${CHAIN_LOGO[prefix] ?? prefix}.png`}
                      alt=""
                      width={20}
                      height={20}
                      className="size-5 rounded-full bg-white"
                    />
                    {c.chain.replace(/ (testnet|sandbox)$/i, '')}
                  </li>
                ))}
            </ul>
            <p className="mt-3 flex items-start gap-2 text-[13px] text-warning">
              <Clock className="mt-0.5 size-3.5 shrink-0" />
              It arrives as an IBC token. Testnet relayers are quiet right now, so it can wait until one runs.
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
