'use client'

/**
 * The phone's side of phone approval. Opened from the pairing code, it makes a key exchange with the laptop
 * (lib/pair/channel.ts: the code alone can't open what follows), shows the six-digit number that comes from it for
 * the person to pick on the laptop, receives key two sealed with the exchanged key, locks it behind this phone's Face ID,
 * then shows every request the laptop sends, decoded from the transaction's own bytes, for the person to approve or
 * decline. Key two never leaves this phone unsealed except when the person moves it back.
 */
import { pqcKeyFromRecoveryCode, pqcSign } from '@qorechain/sdk'
import { createStore, del, get, set } from 'idb-keyval'
import { Check, Smartphone, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { PairCode } from '@/components/wallet/pair-code'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { shortAddress } from '@/lib/chain/account'
import { describeBody, describeFee, describeTargets, describeVaultMessage } from '@/lib/chain/describe'
import { pqcMessage } from '@/lib/chain/split-sign'
import { assertLock, createLock, PasskeyError } from '@/lib/keys/passkey'
import { kekFromPrf, newBrowserKek, newSalt, type SealedSecrets, seal, unseal } from '@/lib/keys/seal'
import {
  b64,
  commitTo,
  newExchange,
  PairChannel,
  type Pairing,
  type PairMessage,
  pairCode,
  readPairingFragment,
  sessionKey,
  unb64,
} from '@/lib/pair/channel'
import { Lock } from '@/lib/wallet/lock-label'

interface PhoneRecord {
  pairing: Pairing
  label: string
  network: string
  accounts: { index: number; name: string; qor1: string }[]
  lock: SealedSecrets
  /** Only when this phone's passkeys can't lock a key (no PRF): a non-extractable key kept by this browser. */
  browserKey?: CryptoKey
  pairedAt: string
}

type Request = Extract<PairMessage, { t: 'sign' | 'sign-raw' | 'return-request' }> & { at: number }

const store = () => createStore('kannuki-phone', 'kv')
const KEY = 'phone:v1'
/** The phone's sealed record holds only key two's backup code; this stands in for the 12 words it never has. */
const NO_WORDS = 'phone-holds-key-two-only'

/** The whole addresses a request pays or authorises, from its own bytes (none if they can't be read). */
function targets(b0: string): { what: string; address: string }[] {
  try {
    return describeTargets(unb64(b0))
  } catch {
    return []
  }
}

/** The fee line for a signing request, or a plain statement that it couldn't be read. */
function feeLine(authInfo: string): string {
  try {
    return describeFee(Uint8Array.from(atob(authInfo), (c) => c.charCodeAt(0)))
  } catch {
    return 'The fee couldn’t be read'
  }
}

export function Approve() {
  const [record, setRecord] = useState<PhoneRecord | null | undefined>(undefined)
  const [pairing, setPairing] = useState<Pairing | null>(null)
  /** The number this phone shows once the exchange is made; the person picks it on the laptop. */
  const [code, setCode] = useState('')
  /** The laptop answered another device's hello and never this phone's. */
  const [elsewhere, setElsewhere] = useState(false)
  /** The key the exchange gave: what this phone keeps as the pairing's key, never the code's own. */
  const session = useRef<string | null>(null)
  const [offer, setOffer] = useState<Extract<PairMessage, { t: 'offer' }> | null>(null)
  const [requests, setRequests] = useState<Request[]>([])
  const [online, setOnline] = useState(false)
  const [noPrf, setNoPrf] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null)
  const channelRef = useRef<PairChannel | null>(null)
  const savedWaiter = useRef<(() => void) | null>(null)

  useEffect(() => {
    get<PhoneRecord>(KEY, store()).then((r) => {
      setRecord(r ?? null)
      const p = r?.pairing ?? readPairingFragment(window.location.hash)
      // The same code read twice is one pairing, not two: a second hello would only spend one of the code's tries.
      setPairing((was) => (was && p && was.channel === p.channel && was.key === p.key ? was : p))
      if (r && window.location.hash) window.history.replaceState(null, '', '/approve')
    })
  }, [])

  const onMessage = useCallback((m: PairMessage) => {
    if (m.t === 'offer') setOffer(m)
    if (m.t === 'return-saved') savedWaiter.current?.()
    if (m.t === 'sign' || m.t === 'sign-raw' || m.t === 'return-request')
      setRequests((rs) =>
        rs.some((r) => 'req' in r && 'req' in m && r.req === m.req) ? rs : [...rs, { ...m, at: Date.now() }],
      )
  }, [])

  useEffect(() => {
    if (!pairing || record === undefined) return
    const ch = new PairChannel(pairing, 'phone')
    channelRef.current = ch
    // Already paired: the stored key is the exchanged one, and the line just carries requests.
    if (record) return ch.listen(onMessage, setOnline)

    // Not paired yet: make the exchange. This phone commits to its key first, takes the first answer meant for
    // that commitment, and only then shows its key; from there the line speaks the exchanged key alone.
    let gone = false
    let done = false
    let other = false
    let stop: () => void = () => {}
    setCode('')
    setElsewhere(false)
    session.current = null
    const late = setTimeout(() => {
      if (!gone && !done && other) setElsewhere(true)
    }, 6_000)
    void (async () => {
      const mine = await newExchange()
      const commit = await commitTo(mine.pub)
      if (gone) return
      stop = ch.listen((m) => {
        if (m.t !== 'hello-ack') return onMessage(m)
        if (m.for !== commit) {
          other = true
          return
        }
        if (done) return
        done = true
        void (async () => {
          const key = await sessionKey(pairing.key, mine.keys, m.pub, m.pub, mine.pub)
          const n = await pairCode(pairing.key, m.pub, mine.pub)
          await ch.send({ t: 'reveal', pub: mine.pub })
          if (gone) return
          ch.rekey(key)
          session.current = key
          setElsewhere(false)
          setCode(n)
        })().catch(() => {
          done = false
        })
      }, setOnline)
      await ch.send({ t: 'hello', commit }).catch(() => undefined)
    })()
    return () => {
      gone = true
      clearTimeout(late)
      stop()
    }
  }, [pairing, record, onMessage])

  async function keepKeyTwo(mode: 'passkey' | 'browser') {
    const key = session.current
    if (!offer || !pairing || !key) return
    // What this phone keeps is the exchanged key: the code it scanned opens nothing from here on.
    const paired: Pairing = { channel: pairing.channel, key }
    setBusy('pair')
    setNote(null)
    try {
      let lock: SealedSecrets
      let browserKey: CryptoKey | undefined
      const secrets = { mnemonic: NO_WORDS, backupCode: offer.backupCode }
      if (mode === 'passkey') {
        const { credentialId, prf } = await createLock(`Kannuki second key · ${offer.label}`)
        const salt = newSalt()
        lock = await seal(secrets, await kekFromPrf(prf, salt), {
          v: 1,
          kind: 'passkey',
          credentialId,
          salt,
          info: 'kannuki/seal/v1',
        })
      } else {
        browserKey = await newBrowserKek()
        lock = await seal(secrets, browserKey, { v: 1, kind: 'browser', info: 'kannuki/seal/v1' })
      }
      const r: PhoneRecord = {
        pairing: paired,
        label: offer.label,
        network: offer.network,
        accounts: offer.accounts,
        lock,
        browserKey,
        pairedAt: new Date().toISOString(),
      }
      await set(KEY, r, store())
      await channelRef.current?.send({ t: 'stored', accounts: offer.accounts.map((a) => a.index) })
      setPairing(paired)
      setRecord(r)
      setOffer(null)
      window.history.replaceState(null, '', '/approve')
    } catch (e) {
      // Any failed attempt offers the browser lock too: never a dead end on a phone whose passkeys won't work.
      setNoPrf(true)
      setNote({
        tone: 'error',
        text:
          e instanceof PasskeyError && (e.kind === 'no-prf' || e.kind === 'unsupported')
            ? 'This phone’s passkeys can’t lock a key. You can lock it to this browser instead.'
            : e instanceof PasskeyError && e.kind === 'cancelled'
              ? 'The prompt was closed. Nothing was stored.'
              : 'Couldn’t lock the second key on this phone.',
      })
    } finally {
      setBusy(null)
    }
  }

  const ownQor1 = record?.accounts.map((a) => a.qor1) ?? []

  async function openCode(): Promise<string> {
    if (record?.lock.kind === 'browser' && record.browserKey)
      return (await unseal(record.lock, record.browserKey)).backupCode
    if (!record?.lock.credentialId || !record.lock.salt) throw new Error('damaged lock')
    const prf = await assertLock(record.lock.credentialId)
    return (await unseal(record.lock, await kekFromPrf(prf, record.lock.salt))).backupCode
  }

  async function answer(r: Request, approve: boolean) {
    const ch = channelRef.current
    if (!ch || !record) return
    const id = 'req' in r ? r.req : 'return'
    setBusy(id)
    setNote(null)
    try {
      if (!approve) {
        if (r.t !== 'return-request') await ch.send({ t: 'declined', req: r.req })
      } else if (r.t === 'return-request') {
        const code = await openCode()
        // Forget key two only once the laptop says it sealed it: a closed Face ID there must not lose the only copy.
        const saved = new Promise<void>((resolve, reject) => {
          savedWaiter.current = resolve
          setTimeout(() => reject(new Error('no-ack')), 3 * 60_000)
        })
        await ch.send({ t: 'returned', backupCode: code })
        try {
          await saved
        } catch {
          setNote({
            tone: 'warning',
            text: 'Your laptop didn’t confirm it saved the second key, so this phone keeps it. Try again from the laptop.',
          })
          return
        } finally {
          savedWaiter.current = null
        }
        await del(KEY, store())
        // The pairing is over: forget its line too, so nothing replays an old offer.
        setPairing(null)
        setOffer(null)
        setRecord(null)
        setNote({
          tone: 'success',
          text: 'Your second key is back on your laptop. This phone no longer holds it.',
        })
      } else {
        // Only accounts this phone was given, and only requests it can read for itself.
        if (!record.accounts.some((a) => a.qor1 === r.qor1 && a.index === r.index)) throw new Error('unknown')
        if (r.t === 'sign-raw' && !describeVaultMessage(unb64(r.bytes), ownQor1)) throw new Error('unknown')
        const code = await openCode()
        const sk = pqcKeyFromRecoveryCode(code, r.qor1).secretKey
        const bytes =
          r.t === 'sign'
            ? pqcMessage({
                chainId: r.chainId,
                version: r.version,
                b0: unb64(r.b0),
                authInfo: unb64(r.authInfo),
              })
            : unb64(r.bytes)
        await ch.send({ t: 'signed', req: r.req, sig: b64(pqcSign(sk, bytes)) })
        setNote({ tone: 'success', text: 'Approved. Your laptop sends it now.' })
      }
      setRequests((rs) => rs.filter((x) => x !== r))
    } catch (e) {
      setNote({
        tone: 'warning',
        text:
          e instanceof PasskeyError && e.kind === 'cancelled'
            ? 'The prompt was closed. Nothing was signed.'
            : e instanceof Error && e.message === 'unknown'
              ? 'This phone can’t read that request, so it won’t sign it. Decline it.'
              : 'That didn’t work. Try again.',
      })
    } finally {
      setBusy(null)
    }
  }

  const fresh = requests.filter((r) => Date.now() - r.at < 3 * 60_000)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col px-5 py-8">
      <div className="flex items-center justify-between">
        <Logo />
        {pairing && (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${online ? 'text-success' : 'text-muted-foreground'}`}
          >
            <span className={`size-1.5 rounded-full ${online ? 'bg-success' : 'bg-muted-foreground'}`} />{' '}
            {online ? 'Connected' : 'Connecting…'}
          </span>
        )}
      </div>

      {record === undefined ? null : !pairing ? (
        <div className="mt-16 text-center">
          <Smartphone className="mx-auto size-12 text-muted-foreground" />
          <h1 className="mt-4 text-[24px] font-semibold">Phone approval</h1>
          <p className="mt-2 text-muted-foreground">
            On your laptop, open Kannuki → Security → Phone approval, and scan the code with this phone.
          </p>
          {note && (
            <div className="mt-6 text-left">
              <Notice tone={note.tone}>{note.text}</Notice>
            </div>
          )}
        </div>
      ) : !record ? (
        <div className="mt-10 flex flex-1 flex-col">
          <h1 className="text-[26px] font-semibold">Pair this phone</h1>
          {offer ? (
            <>
              <p className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-success">
                <Check className="size-4" /> Your laptop picked this phone’s number
              </p>
              <p className="mt-5 text-[19px] leading-snug font-semibold">
                Keep {offer.label}’s second key on this phone?
              </p>
              <p className="mt-1.5 text-[15px] text-muted-foreground">Payments will wait for your OK here.</p>
              <ul className="mt-4 space-y-2">
                {offer.accounts.map((a) => (
                  <li key={a.index} className="flex items-center gap-2 text-sm text-muted-foreground">
                    {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
                    <img
                      src="/tokens/qor.png"
                      alt=""
                      width={20}
                      height={20}
                      className="size-5 rounded-full"
                    />
                    {offer.accounts.length > 1 && <span>{a.name}</span>}
                    <span className="font-mono text-[13px]">{shortAddress(a.qor1, 8, 6)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : code ? (
            <>
              <p className="mt-2 text-muted-foreground">Pick this number on your laptop:</p>
              <div className="mt-4">
                <PairCode code={code} />
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Your laptop shows three numbers. Only this one is yours.
              </p>
            </>
          ) : elsewhere ? (
            <Notice tone="warning">
              Another device opened this code, so your laptop isn’t talking to this phone. On your laptop,
              choose “My phone shows a different number”, make a new code and scan it again.
            </Notice>
          ) : (
            <>
              <p className="mt-2 text-muted-foreground">Connecting to your laptop…</p>
              <div className="mt-4 h-[76px] animate-pulse rounded-3xl bg-surface" />
            </>
          )}
          <div className="mt-auto space-y-3 pt-8">
            {note && <Notice tone={note.tone}>{note.text}</Notice>}
            {offer && (
              <PrimaryButton busy={busy === 'pair'} onClick={() => void keepKeyTwo('passkey')}>
                Lock it here with <Lock />
              </PrimaryButton>
            )}
            {offer && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  // Not this person's laptop: say so, and keep nothing.
                  void channelRef.current?.send({ t: 'declined', req: 'offer' }).catch(() => undefined)
                  setOffer(null)
                  setNote({ tone: 'warning', text: 'Declined. Nothing was stored on this phone.' })
                }}
                className="flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold text-muted-foreground disabled:opacity-60"
              >
                Not me
              </button>
            )}
            {offer && noPrf && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void keepKeyTwo('browser')}
                className="flex h-14 w-full items-center justify-center rounded-full bg-surface text-[17px] font-semibold disabled:opacity-60"
              >
                Lock it to this browser instead
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 flex flex-1 flex-col">
          <h1 className="text-[26px] font-semibold">Approvals</h1>
          {fresh.length === 0 && (
            <p className="mt-1 text-muted-foreground">
              Keep this page open while you use Kannuki on your laptop.
            </p>
          )}
          {note && (
            <div className="mt-4">
              <Notice tone={note.tone}>{note.text}</Notice>
            </div>
          )}
          <ul className="mt-5 space-y-3">
            {fresh.length === 0 && (
              <li className="flex flex-col items-center rounded-3xl bg-surface px-5 py-10 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-background">
                  <Check className="size-5 text-muted-foreground" />
                </span>
                <span className="mt-3 font-semibold">Nothing waiting</span>
                <span className="mt-1 text-sm text-muted-foreground">
                  Requests from your laptop show up here.
                </span>
              </li>
            )}
            {fresh.map((r) => {
              const account = 'qor1' in r ? record.accounts.find((a) => a.qor1 === r.qor1) : undefined
              const known =
                !('qor1' in r) || record.accounts.some((a) => a.qor1 === r.qor1 && a.index === r.index)
              let lines: string[] | null
              try {
                lines =
                  r.t === 'sign'
                    ? describeBody(unb64(r.b0))
                    : r.t === 'sign-raw'
                      ? describeVaultMessage(unb64(r.bytes), ownQor1)
                      : ['Move the second key back to your laptop']
              } catch {
                lines = null
              }
              const readable = known && lines !== null
              const id = 'req' in r ? r.req : 'return'
              return (
                <li key={id} className="rounded-3xl bg-surface p-5">
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
                    <img
                      src="/tokens/qor.png"
                      alt=""
                      width={20}
                      height={20}
                      className="size-5 rounded-full"
                    />
                    {account ? `${account.name} · ` : ''}
                    {r.t === 'sign'
                      ? r.chainId === 'qorechain-diana'
                        ? 'Testnet'
                        : 'Mainnet'
                      : record.network}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {!readable && (
                      <li className="text-[17px] font-semibold text-error">
                        {known
                          ? 'A request this phone can’t read'
                          : 'A request for an account this phone doesn’t hold'}
                      </li>
                    )}
                    {(lines ?? []).map((l, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: messages in their transaction order
                      <li key={i} className="text-[17px] font-semibold">
                        {l}
                      </li>
                    ))}
                  </ul>
                  {r.t === 'sign' && readable && (
                    <dl className="mt-2 space-y-1">
                      {targets(r.b0).map((t) => (
                        <div key={`${t.what}-${t.address}`} className="text-xs text-muted-foreground">
                          <dt className="inline">{t.what}: </dt>
                          <dd className="inline font-mono break-all text-foreground">{t.address}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {r.t === 'sign' && readable && (
                    <p className="mt-2 text-sm text-muted-foreground">{feeLine(r.authInfo)}</p>
                  )}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void answer(r, false)}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-background font-semibold disabled:opacity-50"
                    >
                      <X className="size-4" /> Decline
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null || !readable}
                      onClick={() => void answer(r, true)}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {busy === id ? (
                        <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      ) : (
                        <Check className="size-4" />
                      )}
                      Approve
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </main>
  )
}
