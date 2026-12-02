'use client'

/**
 * Scan to pay: the camera reads a QR code (native BarcodeDetector, else the zxing-wasm polyfill served from this
 * site), or you paste the code or pick a photo. A request in a token you hold opens Send filled in; a request in a
 * token you don't hold can be paid with QOR: an exact-out swap buys exactly what was asked and sends it, in one
 * approval (scan-to-pay with auto-swap).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, Check, ClipboardPaste, ExternalLink, ImageUp, ShieldX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { shortAddress } from '@/lib/chain/account'
import { QOR } from '@/lib/chain/network'
import { DEFAULT_SLIPPAGE_BPS, findRoutes, listPools, swapAndSendMsgs, swapTokens } from '@/lib/chain/swap'
import { signAndSend, type TxOutcome } from '@/lib/chain/tx'
import { listContacts } from '@/lib/contacts'
import { formatAmount, parseAmount } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { type PaymentRequest, readPaymentCode } from '@/lib/payment-request'
import { qk, useBalances } from '@/lib/queries'
import { parseRecipient } from '@/lib/recipients'
import { tokenIdentity } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type Detector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> }

async function makeDetector(): Promise<Detector> {
  const native = (
    globalThis as {
      BarcodeDetector?: {
        new (o: { formats: string[] }): Detector
        getSupportedFormats?: () => Promise<string[]>
      }
    }
  ).BarcodeDetector
  const formats: string[] = (await native?.getSupportedFormats?.().catch(() => [] as string[])) ?? []
  if (native && formats.includes('qr_code')) return new native({ formats: ['qr_code'] })
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? `/wasm/${path}` : prefix + path,
    },
  })
  return new BarcodeDetector({ formats: ['qr_code'] }) as unknown as Detector
}

type CameraState = 'starting' | 'scanning' | 'denied' | 'none'

export function ScanSheet({ onClose, forContact }: { onClose: () => void; forContact?: boolean }) {
  const { net, account, withActive } = useWallet()
  const withLock = useWithLock()
  const sheets = useSheets()
  const qc = useQueryClient()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: listContacts })
  const pools = useQuery({
    queryKey: ['pools', net.id],
    queryFn: () => listPools(net),
    enabled: net.testnetOnlyFeatures,
    staleTime: 60_000,
  })
  const tokens = useQuery({
    queryKey: ['swap-tokens', net.id],
    queryFn: () => swapTokens(net, pools.data ?? []),
    enabled: Boolean(pools.data),
  })
  const videoRef = useRef<HTMLVideoElement>(null)
  const detectorRef = useRef<Detector | null>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [pasted, setPasted] = useState('')
  const [invalid, setInvalid] = useState<string | null>(null)
  const [req, setReq] = useState<PaymentRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<TxOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [quoteIn, setQuoteIn] = useState<bigint | null>(null)

  const held = (d: string) => {
    const b = balances.data?.find((x) => x.denom.toLowerCase() === d.toLowerCase())
    return (b?.main ?? 0n) + (b?.evm ?? 0n)
  }
  const decimalsOf = (d: string) =>
    balances.data?.find((x) => x.denom.toLowerCase() === d.toLowerCase())?.decimals ??
    tokens.data?.find((t) => t.denom === d)?.decimals ??
    6
  const symbolOf = (d: string) => tokens.data?.find((t) => t.denom === d)?.symbol ?? tokenIdentity(d).symbol

  // Camera + scan loop: started once; handle reads current state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the camera starts once per page
  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let stopped = false
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setCamera('none')
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        })
      } catch (e) {
        setCamera(e instanceof DOMException && e.name === 'NotFoundError' ? 'none' : 'denied')
        return
      }
      if (stopped || !videoRef.current) return
      videoRef.current.srcObject = stream
      await videoRef.current.play().catch(() => undefined)
      setCamera('scanning')
      detectorRef.current ??= await makeDetector()
      timer = setInterval(async () => {
        const v = videoRef.current
        if (!v || v.readyState < 2 || !detectorRef.current) return
        const found = await detectorRef.current.detect(v).catch(() => [])
        if (found[0]?.rawValue) {
          if (timer) clearInterval(timer)
          handle(found[0].rawValue)
        }
      }, 250)
    })()
    return () => {
      stopped = true
      if (timer) clearInterval(timer)
      for (const t of stream?.getTracks() ?? []) t.stop()
    }
  }, [])

  function handle(raw: string) {
    const r = readPaymentCode(raw)
    if (!r) return setInvalid(raw.length > 80 ? `${raw.slice(0, 80)}…` : raw)
    setInvalid(null)
    // Scanning for a contact's address: hand it back to the contact form instead of starting a payment.
    if (forContact) {
      sheets.open('contacts', { address: r.to })
      return
    }
    const denom = r.denom
    const amount = r.amount && denom ? parseAmount(r.amount, decimalsOf(denom)) : null
    // A request in a token you don't have enough of, payable with QOR through a pool: offer to pay with QOR.
    if (
      denom &&
      amount &&
      denom !== QOR.denom &&
      held(denom) < amount &&
      net.testnetOnlyFeatures &&
      pools.data &&
      findRoutes(pools.data, QOR.denom, denom).some((rt) => rt.length === 1)
    ) {
      setReq(r)
      return
    }
    const params: Record<string, string> = { to: r.to }
    if (r.amount) params.amount = r.amount
    if (denom) params.denom = denom
    if (r.network) params.net = r.network
    sheets.open('send', params)
  }

  async function detectImage(file: File) {
    detectorRef.current ??= await makeDetector()
    const bmp = await createImageBitmap(file)
    const found = await detectorRef.current.detect(bmp).catch(() => [])
    if (found[0]?.rawValue) handle(found[0].rawValue)
    else setInvalid('No QR code found in that picture.')
  }

  // The pay-with-QOR quote for a request (exact-out: what it costs to buy exactly the amount asked).
  const reqDenom = req?.denom ?? ''
  const reqAmount = req?.amount ? parseAmount(req.amount, decimalsOf(reqDenom)) : null
  const pool =
    req && pools.data
      ? findRoutes(pools.data, QOR.denom, reqDenom).find((r) => r.length === 1)?.[0]
      : undefined
  useEffect(() => {
    if (!pool || !reqAmount) return
    const q = new URLSearchParams({
      pool_id: pool.id.toString(),
      denom_out: reqDenom,
      amount_out: reqAmount.toString(),
    })
    fetch(`${net.rest[0]}/qorechain/amm/v1/quote/exact_out?${q}`)
      .then((r) => r.json())
      .then((b: { amount_in?: string }) => setQuoteIn(b.amount_in ? BigInt(b.amount_in) : null))
      .catch(() => setQuoteIn(null))
  }, [pool, reqAmount, reqDenom, net.rest])

  async function payWithQor() {
    if (!account || !req || !pool || !reqAmount) return
    setBusy(true)
    setError(null)
    try {
      const result = await withActive(async (acct) => {
        const { msgs, gas } = await swapAndSendMsgs(
          net,
          acct,
          pool,
          QOR.denom,
          { denom: reqDenom, amount: reqAmount },
          recipientQor1(req.to),
          DEFAULT_SLIPPAGE_BPS,
        )
        return signAndSend(net, acct, msgs, { gas })
      })
      setOutcome(result)
      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) })
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing was paid.'
          : e instanceof Error
            ? e.message
            : 'Nothing was paid.',
      )
    } finally {
      setBusy(false)
    }
  }

  // ---------------------------------------------------------------- pay-with-QOR result / card
  if (req && reqAmount) {
    const who = contacts.data?.find((c) => c.address === req.to)?.name ?? shortAddress(req.to)
    const sym = symbolOf(reqDenom)
    const maxIn = quoteIn ? (quoteIn * BigInt(10_000 + DEFAULT_SLIPPAGE_BPS)) / 10_000n : null
    const canPay = Boolean(maxIn && held(QOR.denom) > maxIn + 70_000n && parseRecipient(req.to).ok === true)
    if (outcome) {
      const ok = outcome.status === 'included'
      const cond =
        !ok && outcome.status !== 'unknown'
          ? CONDITIONS[outcome.refusal.condition as keyof typeof CONDITIONS]
          : null
      return (
        <>
          <SheetHeader title={ok ? 'Paid' : 'Didn’t go through'} onClose={onClose} />
          <div className="flex flex-1 flex-col items-center px-5 pb-8 text-center">
            <span
              className={`grid size-16 place-items-center rounded-full ${ok ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
            >
              {ok ? <Check className="size-8" /> : <ShieldX className="size-8" />}
            </span>
            <p className="mt-4 font-display text-[32px]">
              {req.amount} {sym}
            </p>
            <p className="text-muted-foreground">to {who}, paid with QOR</p>
            {cond && <p className="mt-4 text-sm">{cond.copy}</p>}
            {outcome.status !== 'refused' && (
              <a
                href={net.explorerTx(outcome.hash)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-sm text-link"
              >
                View on the explorer <ExternalLink className="size-3.5" />
              </a>
            )}
            <PrimaryButton className="mt-auto" onClick={onClose}>
              Done
            </PrimaryButton>
          </div>
        </>
      )
    }
    return (
      <>
        <SheetHeader title="Pay request" onBack={() => setReq(null)} onClose={onClose} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <p className="text-sm text-muted-foreground">{who} asks for</p>
          <div className="mt-1 flex items-center justify-between">
            <span className="font-display text-[40px] leading-none">
              {req.amount} {sym}
            </span>
            <TokenIcon token={tokenIdentity(reqDenom, sym)} size={44} />
          </div>
          <p className="mt-3 text-[15px]">
            You have {formatAmount(held(reqDenom), decimalsOf(reqDenom))} {sym}. Pay with QOR instead: Kannuki
            buys exactly {req.amount} {sym} and sends it, in one approval.
          </p>
          <div className="mt-5 divide-y rounded-3xl bg-surface text-sm">
            <div className="flex justify-between px-4 py-3">
              <span className="text-muted-foreground">You pay about</span>
              <span className="tabular">{quoteIn ? `${formatAmount(quoteIn, 6)} QOR` : '—'}</span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-muted-foreground">At most</span>
              <span className="tabular">{maxIn ? `${formatAmount(maxIn, 6)} QOR` : '—'}</span>
            </div>
            <div className="flex justify-between px-4 py-3">
              <span className="text-muted-foreground">Through</span>
              <span>
                QOR → {sym} · pool {pool?.id.toString()}
              </span>
            </div>
          </div>
          <div className="mt-auto space-y-3 pt-8">
            {error && <Notice tone="warning">{error}</Notice>}
            {!canPay && maxIn && <Notice tone="warning">Not enough QOR for this, with the fee.</Notice>}
            <PrimaryButton busy={busy} disabled={!canPay} onClick={payWithQor}>
              {withLock('Pay with QOR')}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- scanner
  return (
    <>
      <SheetHeader title={forContact ? 'Scan an address' : 'Scan to pay'} onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <div className="relative mx-auto aspect-square w-full max-w-[360px] overflow-hidden rounded-3xl bg-surface">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`size-full object-cover ${camera === 'scanning' ? '' : 'hidden'}`}
          />
          {camera === 'scanning' && (
            <div className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-white/80" />
          )}
          {camera !== 'scanning' && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <Camera className="mx-auto size-10 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">
                  {camera === 'starting'
                    ? 'Starting the camera…'
                    : camera === 'denied'
                      ? 'Camera blocked. Allow it for this site, or paste the code below.'
                      : 'No camera here. Paste the code or pick a photo.'}
                </p>
              </div>
            </div>
          )}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Point at a QoreChain address or a payment request.
        </p>
        {invalid && <Notice tone="warning">That code isn’t a payment: {invalid}</Notice>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (pasted.trim()) handle(pasted)
          }}
          className="mt-5 flex h-12 items-center gap-2 rounded-full border bg-surface pr-1.5 pl-4"
        >
          <ClipboardPaste className="size-4 text-muted-foreground" />
          <input
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="Paste an address or request link"
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
          <button
            type="submit"
            disabled={!pasted.trim()}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            Go
          </button>
        </form>
        <label className="mt-3 flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold hover:bg-surface-2">
          <ImageUp className="size-4" /> Pick a photo of a code
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && void detectImage(e.target.files[0])}
          />
        </label>
      </div>
    </>
  )
}

/** A request's `to` as a qor1 address (0x and qor1 are the same account). */
function recipientQor1(to: string): string {
  const p = parseRecipient(to)
  return p.ok === true && p.recipient.kind === 'qor' ? p.recipient.qor1 : to
}
