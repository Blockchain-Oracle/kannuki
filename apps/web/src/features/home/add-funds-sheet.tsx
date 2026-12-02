'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowDownLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { SheetHeader } from '@/components/shell/sheet-header'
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
        srcs.slice(0, 3).map((src, i) => (
          // biome-ignore lint/performance/noImgElement: small local logos
          <img
            key={src}
            src={src}
            alt=""
            width={24}
            height={24}
            className="absolute size-6 rounded-full bg-white p-px ring-2 ring-background"
            style={{ left: i * 8, top: i % 2 ? 14 : 2 }}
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
          sub="Send from your QoreX wallet; its 12 words stay in QoreX"
          onClick={() => sheets.open('qorex')}
        />
        {testnet && (
          <Row
            media={<Logos srcs={['/tokens/atom.png', '/tokens/osmo.png', '/tokens/inj.png']} />}
            title="From another chain (IBC)"
            sub="Cosmos Hub, Osmosis, Injective and more"
            onClick={() => setIbcOpen((o) => !o)}
          />
        )}
        {testnet && ibcOpen && (
          <div className="mx-3 rounded-2xl bg-surface p-4 text-sm">
            <p>Send to this address over IBC from one of these testnets. It arrives as an IBC token.</p>
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-background p-2 pl-3">
              <span className="min-w-0 flex-1 font-mono text-xs break-all">{account.qor1}</span>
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
                      : { tone: 'warning', text: 'Couldn’t copy: select the address above and copy it.' },
                  )
                }}
                className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold"
              >
                Copy
              </button>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {Object.entries(IBC_CHAINS)
                .filter(([, c]) => !c.expired)
                .map(([prefix, c]) => (
                  <li key={prefix} className="flex items-center gap-2">
                    {/* biome-ignore lint/performance/noImgElement: small local logo */}
                    <img
                      src={`/tokens/${CHAIN_LOGO[prefix] ?? prefix}.png`}
                      alt=""
                      width={20}
                      height={20}
                      className="size-5 rounded-full bg-white p-px"
                    />
                    <span className="truncate">{c.chain.replace(/ (testnet|sandbox)$/i, '')}</span>
                  </li>
                ))}
            </ul>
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
