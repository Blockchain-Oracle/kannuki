'use client'

/**
 * Bring funds from QoreX: QoreX (the official QoreChain wallet) connects to this page and signs a bank send into the
 * Kannuki account. Nobody types an old wallet's 12 words into anything. API: window.qorex.native (enable, getKey,
 * signAndBroadcast with protobuf message bytes).
 */
import { useQueryClient } from '@tanstack/react-query'
import { MsgSend } from 'cosmjs-types/cosmos/bank/v1beta1/tx'
import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { shortAddress } from '@/lib/chain/account'
import { restGet } from '@/lib/chain/rest'
import { formatAmount, parseAmount } from '@/lib/format'
import { qk } from '@/lib/queries'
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
  const provider = typeof window === 'undefined' ? null : qorex()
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
        {!provider ? (
          <>
            <p className="text-[17px]">
              Open this page where QoreX is installed: the QoreX browser extension, or the QoreX app’s
              browser.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              QoreX signs one transfer into this wallet. Your QoreX words stay in QoreX.
            </p>
            <a
              href="https://qorechain.io"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-link"
            >
              Get QoreX <ExternalLink className="size-3.5" />
            </a>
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
                <span className="font-mono">{shortAddress(from.address, 10, 6)}</span>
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
