'use client'

/**
 * A site like any other, talking to Kannuki's extension through `window.kannuki`: connect, sign in with both keys
 * (and check the signatures right here), and ask for a payment. Everything shown comes back from the extension or
 * from QoreChain.
 */
import { Check, ExternalLink, Loader2, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'
import { shortAddress } from '@/lib/chain/account'
import { NETWORKS } from '@/lib/chain/network'
import { keyTwoStatus } from '@/lib/chain/reads'
import type { ConnectedAccount, KannukiProvider, SendResult, SignedMessage } from '@/lib/connect/protocol'
import { verifySignedMessage } from '@/lib/connect/sign'

/** The public rob-me wallet: a real address to pay a cent of test QOR to. */
const PAY_TO = 'qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926'

const provider = (): KannukiProvider | null =>
  (window as unknown as { kannuki?: KannukiProvider }).kannuki ?? null

const CARD = 'rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10'
const BTN =
  'inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground disabled:opacity-40'

function Verdict({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[15px]">
      {ok === null ? (
        <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
      ) : ok ? (
        <Check className="mt-0.5 size-4 shrink-0 text-success" />
      ) : (
        <X className="mt-0.5 size-4 shrink-0 text-error" />
      )}
      <span>{children}</span>
    </li>
  )
}

export function ConnectDemo() {
  const [has, setHas] = useState<boolean | null>(null)
  const [account, setAccount] = useState<ConnectedAccount | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState<'connect' | 'sign' | 'pay' | null>(null)
  const [message, setMessage] = useState('')
  const [signed, setSigned] = useState<SignedMessage | null>(null)
  const [onChain, setOnChain] = useState<boolean | null>(null)
  const [paid, setPaid] = useState<SendResult | null>(null)

  useEffect(() => {
    setMessage(
      `Sign in to ${window.location.host} at ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    )
    const look = () => {
      const p = provider()
      setHas(Boolean(p))
      // A site that was connected before gets the account back without asking again.
      p?.request({ method: 'kannuki_accounts' }).then(setAccount, () => {})
    }
    look()
    window.addEventListener('kannuki#initialized', look)
    const t = setTimeout(look, 600)
    return () => {
      window.removeEventListener('kannuki#initialized', look)
      clearTimeout(t)
    }
  }, [])

  const said = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
  const net = NETWORKS[account?.network ?? 'testnet']
  const checks = signed ? verifySignedMessage(signed) : null

  async function connect() {
    setBusy('connect')
    setNote(null)
    try {
      setAccount((await provider()?.request({ method: 'kannuki_connect' })) ?? null)
    } catch (e) {
      setNote(said(e))
    } finally {
      setBusy(null)
    }
  }

  async function sign() {
    const p = provider()
    if (!p || !account) return
    setBusy('sign')
    setNote(null)
    setSigned(null)
    setOnChain(null)
    try {
      const s = await p.request({ method: 'kannuki_signMessage', params: { message } })
      setSigned(s)
      // Is the key that signed the one QoreChain has on record for this account?
      const k = await keyTwoStatus(NETWORKS[account.network], account.qor1).catch(() => null)
      setOnChain(Boolean(k?.registered && k.publicKeyHex?.toLowerCase() === s.pqcPublicKey.toLowerCase()))
    } catch (e) {
      setNote(said(e))
    } finally {
      setBusy(null)
    }
  }

  async function pay() {
    const p = provider()
    if (!p) return
    setBusy('pay')
    setNote(null)
    setPaid(null)
    try {
      setPaid(
        await p.request({
          method: 'kannuki_send',
          params: { to: PAY_TO, amount: '0.01', memo: 'Connect demo' },
        }),
      )
    } catch (e) {
      setNote(said(e))
    } finally {
      setBusy(null)
    }
  }

  if (has === false) {
    return (
      <div className={CARD}>
        <p className="text-[22px] font-medium tracking-tight">Kannuki’s extension isn’t in this browser</p>
        <p className="mt-2 max-w-lg text-muted-foreground">
          This page talks to the extension. Install it in Chrome (it takes a minute), then come back and
          reload.
        </p>
        <Link href={'/docs/extension' as Route} className={`${BTN} mt-6`}>
          <BrandMark name="chrome" className="size-4" /> Get the extension
        </Link>
      </div>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <section className={CARD}>
        <p className="text-xs font-semibold tracking-[0.2em] text-link uppercase">1 · Connect</p>
        <h2 className="mt-3 text-[24px] leading-tight font-medium tracking-tight">Ask for the address</h2>
        {account ? (
          <div className="mt-5 rounded-2xl bg-surface p-4">
            <p className="font-semibold">{account.name}</p>
            <p className="font-mono text-[13px] text-muted-foreground">{shortAddress(account.qor1, 12, 8)}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {account.network === 'mainnet' ? 'QoreChain mainnet' : 'QoreChain testnet'} · connected
            </p>
            <button
              type="button"
              onClick={async () => {
                await provider()?.request({ method: 'kannuki_disconnect' })
                setAccount(null)
                setSigned(null)
                setPaid(null)
              }}
              className="mt-3 text-sm font-semibold text-link"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <>
            <p className="mt-2 text-muted-foreground">The extension opens its own window and asks you.</p>
            <button
              type="button"
              onClick={connect}
              disabled={busy !== null || has === null}
              className={`${BTN} mt-6`}
            >
              {busy === 'connect' ? 'Waiting for you…' : 'Connect Kannuki'}
            </button>
          </>
        )}
      </section>

      <section className={CARD}>
        <p className="text-xs font-semibold tracking-[0.2em] text-link uppercase">2 · Sign in</p>
        <h2 className="mt-3 text-[24px] leading-tight font-medium tracking-tight">Prove it with both keys</h2>
        <label className="mt-4 block">
          <span className="text-sm text-muted-foreground">The message this site asks you to sign</span>
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[15px] outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        <button
          type="button"
          onClick={sign}
          disabled={!account || busy !== null || !message}
          className={`${BTN} mt-4`}
        >
          {busy === 'sign' ? 'Waiting for you…' : 'Sign in with Kannuki'}
        </button>
        {signed && checks && (
          <ul className="mt-5 space-y-2">
            <Verdict ok={checks.classical}>Key one’s signature checks out (secp256k1).</Verdict>
            <Verdict ok={checks.postQuantum}>Key two’s signature checks out (ML-DSA-87).</Verdict>
            <Verdict ok={onChain}>
              {onChain === false
                ? 'QoreChain has no such second key for this account yet (it registers with the first funds).'
                : 'Key two is the one QoreChain has registered for this account.'}
            </Verdict>
          </ul>
        )}
      </section>

      <section className={CARD}>
        <p className="text-xs font-semibold tracking-[0.2em] text-link uppercase">3 · Pay</p>
        <h2 className="mt-3 text-[24px] leading-tight font-medium tracking-tight">Ask for a payment</h2>
        <p className="mt-2 text-muted-foreground">
          0.01 test QOR to our public wallet. You approve it in the extension.
        </p>
        <button type="button" onClick={pay} disabled={!account || busy !== null} className={`${BTN} mt-6`}>
          {busy === 'pay' ? 'Waiting for you…' : 'Pay with Kannuki'}
        </button>
        {paid && (
          <div
            className={`mt-5 rounded-2xl p-4 ${paid.status === 'refused' ? 'bg-error-muted' : 'bg-success-muted'}`}
          >
            {paid.status === 'refused' ? (
              <>
                <p className="font-semibold text-error">Not sent</p>
                <p className="mt-1 text-sm">{paid.reason}</p>
              </>
            ) : (
              <>
                <p className="font-semibold text-success">
                  {paid.status === 'included' ? 'Paid' : 'Sent, waiting for a block'}
                </p>
                <a
                  href={net.explorerTx(paid.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-link"
                >
                  {paid.hash.slice(0, 16)}… <ExternalLink className="size-3" />
                </a>
              </>
            )}
          </div>
        )}
      </section>

      {note && (
        <p className="rounded-2xl bg-warning-muted px-4 py-3 text-sm font-medium text-warning lg:col-span-3">
          {note}
        </p>
      )}
    </div>
  )
}
