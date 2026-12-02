'use client'

/**
 * Bring funds from QoreX: QoreX (the official QoreChain wallet) connects to this page and signs a bank send into the
 * Kannuki account. Nobody types an old wallet's 12 words into anything. API: window.qorex.native (enable, getKey,
 * signAndBroadcast with protobuf message bytes).
 */
import { useQueryClient } from '@tanstack/react-query'
import { MsgSend } from 'cosmjs-types/cosmos/bank/v1beta1/tx'
import { ArrowDownLeft, Check, ChevronRight, Copy, ExternalLink, Link2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton, SecondaryButton } from '@/features/start/ui'
import { shortAddress } from '@/lib/chain/account'
import { restGet } from '@/lib/chain/rest'
import { formatAmount, parseAmount } from '@/lib/format'
import { SITE } from '@/lib/nav'
import { qk } from '@/lib/queries'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

interface QorexNative {
  enable: (chainId: string) => Promise<void>
  getKey: (chainId: string) => Promise<{ bech32Address: string }>
  signAndBroadcast: (req: {
    chainId: string
    messages: { typeUrl: string; value: Uint8Array }[]
    memo?: string
    gasLimit?: number
  }) => Promise<{ txHash: string; code: number }>
}

function qorex(): QorexNative | null {
  return (globalThis as { qorex?: { native?: QorexNative } }).qorex?.native ?? null
}

/** Left in QoreX for its fee (and its one-time key registration if this is its first transaction). */
const FEE_ROOM = 150_000n

export function QorexSheet({ onClose }: { onClose: () => void }) {
  const { account, net } = useWallet()
  const qc = useQueryClient()
  const [from, setFrom] = useState<{ address: string; uqor: bigint } | null>(null)
  const [amount, setAmount] = useState('')
  const [state, setState] = useState<'idle' | 'connecting' | 'sending' | 'sent' | 'error' | 'rejected'>(
    'idle',
  )
  const [hash, setHash] = useState<string | null>(null)
  const sheets = useSheets()
  // QoreX injects itself a moment after the page loads, so look for a few seconds before saying it isn't here.
  const [provider, setProvider] = useState<QorexNative | null>(null)
  const [looking, setLooking] = useState(true)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!looking) return
    let tries = 0
    const look = () => {
      const p = qorex()
      if (p) setProvider(p)
      tries += 1
      if (p || tries >= 6) {
        setLooking(false)
        return true
      }
      return false
    }
    if (look()) return
    const t = setInterval(() => look() && clearInterval(t), 500)
    return () => clearInterval(t)
  }, [looking])
  if (!account) return null

  async function connect() {
    const p = qorex()
    if (!p) return
    setState('connecting')
    try {
      await p.enable(net.chainId)
      const key = await p.getKey(net.chainId)
      const bal = await restGet<{ balances: { denom: string; amount: string }[] }>(
        net,
        `/cosmos/bank/v1beta1/balances/${key.bech32Address}`,
      )
      const uqor = BigInt(bal.balances.find((b) => b.denom === 'uqor')?.amount ?? '0')
      setFrom({ address: key.bech32Address, uqor })
      const max = uqor > FEE_ROOM ? uqor - FEE_ROOM : 0n
      setAmount(formatAmount(max, 6).replace(/,/g, ''))
      setState('idle')
    } catch {
      setState('rejected')
    }
  }

  async function send() {
    const p = qorex()
    const base = parseAmount(amount, 6)
    if (!p || !from || !base || !account) return
    setState('sending')
    try {
      const value = MsgSend.encode(
        MsgSend.fromPartial({
          fromAddress: from.address,
          toAddress: account.qor1,
          amount: [{ denom: 'uqor', amount: base.toString() }],
        }),
      ).finish()
      const res = await p.signAndBroadcast({
        chainId: net.chainId,
        messages: [{ typeUrl: '/cosmos.bank.v1beta1.MsgSend', value }],
        memo: 'To my Kannuki wallet',
        gasLimit: 300_000,
      })
      setHash(res.txHash)
      setState(res.code === 0 ? 'sent' : 'error')
      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) })
    } catch (e) {
      setState(
        String(e).includes('4001') || String(e).toLowerCase().includes('rejected') ? 'rejected' : 'error',
      )
    }
  }

  const base = parseAmount(amount, 6)
  const tooMuch = from && base !== null ? base > from.uqor : false

  return (
    <>
      <SheetHeader title="Bring funds from QoreX" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {!provider && looking ? (
          <p className="flex items-center gap-3 text-[17px] text-muted-foreground">
            {/* biome-ignore lint/performance/noImgElement: QoreX's own mark */}
            <img
              src="/tokens/qorex.png"
              alt=""
              width={40}
              height={40}
              className="size-10 animate-pulse rounded-full"
            />
            Looking for QoreX…
          </p>
        ) : !provider ? (
          <>
            <div className="flex items-center gap-3.5">
              {/* biome-ignore lint/performance/noImgElement: QoreX's own mark */}
              <img src="/tokens/qorex.png" alt="" width={48} height={48} className="size-12 rounded-full" />
              <div>
                <p className="text-[19px] leading-tight font-semibold">QoreX isn’t in this browser</p>
                <p className="text-sm text-muted-foreground">QoreX is QoreChain’s own wallet.</p>
              </div>
            </div>
            <p className="mt-4 text-[15px] text-muted-foreground">
              If you keep QOR in QoreX, it can send it here with one approval. Its 12 words stay inside it;
              you never type them anywhere.
            </p>
            <ul className="mt-5 space-y-2">
              <li>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await navigator.clipboard
                      ?.writeText(`${SITE}/app?sheet=qorex`)
                      .then(() => true)
                      .catch(() => false)
                    setCopied(ok)
                  }}
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-surface p-3.5 text-left transition-colors hover:bg-surface-2"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
                    <Link2 className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold">
                      I have QoreX{' '}
                      {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {copied
                        ? 'Link copied. Open it in the browser where QoreX is.'
                        : 'Copy this page’s link and open it in the browser where QoreX is.'}
                    </span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => sheets.open('receive')}
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-surface p-3.5 text-left transition-colors hover:bg-surface-2"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
                    <ArrowDownLeft className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">I don’t use QoreX</span>
                    <span className="block text-[13px] text-muted-foreground">
                      Send from any wallet or exchange to your address.
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </button>
              </li>
              <li>
                <a
                  href="https://qorechain.io"
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-surface p-3.5 text-left transition-colors hover:bg-surface-2"
                >
                  {/* biome-ignore lint/performance/noImgElement: QoreX's own mark */}
                  <img
                    src="/tokens/qorex.png"
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 rounded-full"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Get QoreX</span>
                    <span className="block text-[13px] text-muted-foreground">From QoreChain’s site.</span>
                  </span>
                  <ExternalLink className="size-4 text-muted-foreground" />
                </a>
              </li>
            </ul>
          </>
        ) : !from ? (
          <p className="text-[17px]">
            QoreX will ask to connect, then to sign one transfer into this wallet.
          </p>
        ) : (
          <>
            <div className="rounded-3xl bg-surface p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">From QoreX</span>
                <span className="font-mono">{shortAddress(from.address)}</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-muted-foreground">Available</span>
                <span className="tabular">{formatAmount(from.uqor, 6)} QOR</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-muted-foreground">To</span>
                <span>{account.name}</span>
              </div>
            </div>
            <label className="mt-5 block">
              <span className="text-sm text-muted-foreground">Amount (QOR)</span>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                className="mt-1 h-14 w-full rounded-2xl bg-surface px-4 font-display text-[28px] outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            {tooMuch && <p className="mt-2 text-sm text-warning">More than QoreX holds.</p>}
          </>
        )}
        <div className="mt-auto space-y-3 pt-8">
          {state === 'rejected' && <Notice tone="warning">QoreX said no. Nothing was sent.</Notice>}
          {state === 'error' && <Notice tone="error">The transfer didn’t go through. Nothing moved.</Notice>}
          {state === 'sent' && hash && (
            <Notice tone="success">
              Sent. It shows on Home in a few seconds.{' '}
              <a href={net.explorerTx(hash)} target="_blank" rel="noreferrer" className="underline">
                View
              </a>
            </Notice>
          )}
          {!provider && !looking && (
            <SecondaryButton onClick={() => setLooking(true)}>Check again</SecondaryButton>
          )}
          {provider && !from && (
            <PrimaryButton busy={state === 'connecting'} onClick={connect}>
              Connect QoreX
            </PrimaryButton>
          )}
          {from && state !== 'sent' && (
            <PrimaryButton busy={state === 'sending'} disabled={!base || tooMuch} onClick={send}>
              Send to Kannuki
            </PrimaryButton>
          )}
          {state === 'sent' && <PrimaryButton onClick={onClose}>Done</PrimaryButton>}
        </div>
      </div>
    </>
  )
}
