'use client'

/**
 * Phone approval (the optional second device). Pair: this page shows a code for the phone's camera; the two devices
 * make a key exchange (lib/pair/channel.ts) and the phone shows a six-digit number that comes from it; this page asks
 * WHICH number the phone shows (the real one among two made-up ones), so nobody confirms without looking. Only then does
 * key two go to the phone, sealed with the exchanged key (the code alone can't open it); the phone locks it with its
 * own Face ID, and only then does this device drop its copy. From then on every transaction is prepared here and
 * signed with key two on the phone. Move back: the phone approves and returns key two here, and this device checks
 * it really is this wallet's key two before it tells the phone to forget.
 */
import { useQuery } from '@tanstack/react-query'
import { BellRing, Check, KeyRound, ShieldCheck, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { PairCode } from '@/components/wallet/pair-code'
import { Qr } from '@/components/wallet/qr'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { protectedAccount } from '@/lib/chain/account'
import { keyTwoStatus } from '@/lib/chain/reads'
import { formatWhen } from '@/lib/format'
import { lockChangeUnfinished } from '@/lib/keys/rotate'
import { openLock, reseal, toHex } from '@/lib/keys/session'
import { KEY_TWO_ON_PHONE, saveWallet } from '@/lib/keys/store'
import { siteOrigin } from '@/lib/nav'
import {
  codeChoices,
  commitTo,
  MAX_HELLOS,
  newExchange,
  newPairing,
  PairChannel,
  type Pairing,
  pairCode,
  pairingLink,
  sessionKey,
} from '@/lib/pair/channel'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type Step = 'intro' | 'qr' | 'sending' | 'done' | 'paired' | 'returning'

export function PhoneSheet({ onClose }: { onClose: () => void }) {
  const { wallet, network, net, setWallet } = useWallet()
  const withLock = useWithLock()
  const sheets = useSheets()
  const [step, setStep] = useState<Step>(wallet?.phone ? 'paired' : 'intro')
  const [pairing, setPairing] = useState<Pairing | null>(null)
  /** What the exchange with the phone gave: the number it should show (among two made-up ones) and the shared key. */
  const [match, setMatch] = useState<{ code: string; choices: string[]; session: string } | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const channel = useRef<PairChannel | null>(null)
  const resolver = useRef<((m: string) => void) | null>(null)
  /** True only for a code made just now: an existing pairing's line never takes part in a key exchange. */
  const fresh = useRef(false)

  useEffect(() => {
    if (!pairing) return
    const ch = new PairChannel(pairing, 'laptop')
    channel.current = ch
    const exchanging = fresh.current
    let hellos = 0
    // Every hello this code has answered, by its commitment, each with the key made for it. The phone in your hand
    // is whichever one REVEALS: a stale hello (a reload, a second tab) arriving late can't push the live one out.
    const answered = new Map<string, { keys: CryptoKeyPair; pub: string }>()
    let current = ''
    // One at a time, in the order they arrived.
    let queue = Promise.resolve()
    const next = (fn: () => Promise<void>) => {
      queue = queue.then(fn).catch(() => undefined)
    }
    const hello = async (commit: string) => {
      if (answered.has(commit)) return
      hellos++
      if (hellos > MAX_HELLOS) {
        answered.clear()
        setMatch(null)
        setPicked(null)
        setPairing(null)
        setStep('intro')
        setError('That code was opened too many times, so it was thrown away. Nothing was sent.')
        return
      }
      // A fresh key for every hello: whoever says hello has to commit before seeing it.
      const mine = await newExchange()
      answered.set(commit, mine)
      await ch.send({ t: 'hello-ack', pub: mine.pub, for: commit })
    }
    const reveal = async (pub: string) => {
      const commit = await commitTo(pub)
      const mine = answered.get(commit)
      if (!mine || commit === current) return
      const session = await sessionKey(pairing.key, mine.keys, pub, mine.pub, pub)
      const code = await pairCode(pairing.key, mine.pub, pub)
      current = commit
      setPicked(null)
      setMatch({ code, choices: codeChoices(code), session })
    }
    return ch.listen((m) => {
      if (exchanging && m.t === 'hello' && m.commit) {
        const commit = m.commit
        next(() => hello(commit))
      }
      if (exchanging && m.t === 'reveal') next(() => reveal(m.pub))
      if (m.t === 'stored') resolver.current?.('stored')
      if (m.t === 'declined' && m.req === 'offer') resolver.current?.('declined')
      if (m.t === 'returned') resolver.current?.(`returned:${m.backupCode}`)
    })
  }, [pairing])

  // Every account must already hold its own key two on chain: registration needs key two itself, so it can't happen
  // from this device once the key is on the phone (Codex S15 review).
  const unprotected = useQuery({
    queryKey: ['pair-ready', net.id, wallet?.accounts.map((a) => a.qor1).join(',')],
    queryFn: async () => {
      const out: string[] = []
      for (const a of wallet?.accounts ?? []) {
        const s = await keyTwoStatus(net, a.qor1)
        if (!s.registered || !s.possessionProven || s.publicKeyHex !== a.pqPublicKeyHex) out.push(a.name)
      }
      return out
    },
    enabled: Boolean(wallet) && !wallet?.phone,
  })

  if (!wallet) return null
  const until = (what: string) =>
    new Promise<string>((resolve, reject) => {
      resolver.current = (m) =>
        m.startsWith(what)
          ? resolve(m)
          : m === 'declined'
            ? reject(new Error('Declined on your phone. Nothing changed.'))
            : undefined
      setTimeout(() => reject(new Error('Your phone didn’t answer. Nothing changed.')), 3 * 60_000)
    })

  /** Throw the code away: nothing has left this device, and the next try starts from a new code. */
  function startOver(why: string) {
    setPairing(null)
    setMatch(null)
    setPicked(null)
    setStep('intro')
    setError(why)
  }

  async function send() {
    if (!wallet || !pairing || !channel.current || !match || picked === null) return
    if (match.choices[picked] !== match.code) {
      startOver(
        'That isn’t the number your phone should show, so nothing was sent. If it showed a different one, another device may have opened the code.',
      )
      return
    }
    setStep('sending')
    setError(null)
    try {
      const { secrets, kek } = await openLock(wallet)
      // From here the line speaks only the exchanged key: the code on screen can no longer open or forge anything.
      channel.current.rekey(match.session)
      await channel.current.send({
        t: 'offer',
        label: wallet.accounts[0]?.name ?? 'Kannuki wallet',
        network,
        accounts: wallet.accounts.map((a) => ({ index: a.index, name: a.name, qor1: a.qor1 })),
        backupCode: secrets.backupCode,
      })
      await until('stored')
      // The phone has it, locked: only now does this device stop holding key two.
      const next = {
        ...wallet,
        lock: await reseal(wallet, { mnemonic: secrets.mnemonic, backupCode: KEY_TWO_ON_PHONE }, kek),
        phone: { channel: pairing.channel, key: match.session, pairedAt: new Date().toISOString() },
      }
      await saveWallet(next)
      setWallet(next)
      setStep('done')
    } catch (e) {
      setStep('qr')
      setError(e instanceof Error ? e.message : 'Pairing didn’t finish. Nothing changed.')
    }
  }

  async function moveBack() {
    if (!wallet?.phone) return
    setStep('returning')
    setError(null)
    try {
      const p = { channel: wallet.phone.channel, key: wallet.phone.key }
      fresh.current = false
      setPairing(p)
      const ch = new PairChannel(p, 'laptop')
      channel.current = ch
      const answer = until('returned:')
      await ch.send({ t: 'return-request' })
      const code = (await answer).slice('returned:'.length)
      const { secrets, kek } = await openLock(wallet)
      // Check it before the phone is told to forget: what came back must be this wallet's key two for every
      // account, or the only good copy would be thrown away for one this device can't sign with.
      for (const a of wallet.accounts) {
        const made = await protectedAccount({ mnemonic: secrets.mnemonic, backupCode: code }, a.index).catch(
          () => null,
        )
        if (!made || toHex(made.pqc.publicKey) !== a.pqPublicKeyHex)
          throw new Error(
            'What your phone sent back isn’t this wallet’s second key, so nothing changed. It is still on your phone.',
          )
      }
      const next = {
        ...wallet,
        lock: await reseal(wallet, { mnemonic: secrets.mnemonic, backupCode: code }, kek),
        phone: undefined,
      }
      await saveWallet(next)
      setWallet(next)
      // Sealed here: tell the phone it may forget its copy now.
      await ch.send({ t: 'return-saved' }).catch(() => undefined)
      setStep('intro')
    } catch (e) {
      setStep('paired')
      setError(e instanceof Error ? e.message : 'Your second key is still on your phone.')
    }
  }

  const blocked =
    lockChangeUnfinished(wallet) ||
    !wallet.backupSavedAt ||
    unprotected.isPending ||
    (unprotected.data?.length ?? 0) > 0

  const paired = (step === 'paired' || step === 'returning' || step === 'done') && Boolean(wallet.phone)

  return (
    <>
      <SheetHeader title="Phone approval" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {step === 'intro' && (
          <>
            {error && (
              <div className="mb-5">
                <Notice tone="warning">{error}</Notice>
              </div>
            )}
            <Smartphone className="size-10" />
            <h3 className="mt-4 text-[22px] leading-tight font-semibold">
              Approve every payment on your phone
            </h3>
            <ul className="mt-5 space-y-3.5 text-[15px]">
              {(
                [
                  [ShieldCheck, 'This laptop and your 12 words can’t move a coin without it'],
                  [BellRing, 'Keep the approvals page open on your phone'],
                  [KeyRound, 'Your backup code still restores the second key'],
                ] as const
              ).map(([Icon, line]) => (
                <li key={line} className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface">
                    <Icon className="size-4" />
                  </span>
                  {line}
                </li>
              ))}
            </ul>
            {!wallet.backupSavedAt && (
              <Notice tone="warning">
                Save your backup code first: it’s the way back if the phone is lost.{' '}
                <button
                  type="button"
                  onClick={() => sheets.open('backup')}
                  className="font-semibold underline"
                >
                  Save it now
                </button>
              </Notice>
            )}
            {(unprotected.data?.length ?? 0) > 0 && (
              <Notice tone="warning">
                Protect {unprotected.data?.join(', ')} first: the second key is registered from this device.{' '}
                <button
                  type="button"
                  onClick={() => sheets.open('protect')}
                  className="font-semibold underline"
                >
                  Protect
                </button>
              </Notice>
            )}
            {lockChangeUnfinished(wallet) && (
              <Notice tone="warning">
                Finish the lock change first.{' '}
                <button type="button" onClick={() => sheets.open('lock')} className="font-semibold underline">
                  Finish it
                </button>
              </Notice>
            )}
          </>
        )}

        {(step === 'qr' || step === 'sending') && pairing && !match && (
          <div>
            <p className="text-[22px] leading-tight font-semibold">Scan this with your phone</p>
            <p className="mt-1.5 text-[15px] text-muted-foreground">
              It will show a number. You’ll pick it here.
            </p>
            <div className="mt-6 flex justify-center">
              <Qr
                value={pairingLink(siteOrigin(), pairing)}
                size={220}
                label="Pairing code for your phone"
                logo="/tokens/qor.png"
              />
            </div>
            {/* Scanning only: the code is never put on the clipboard or sent as a link. */}
            <p className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <span className="size-2 animate-pulse rounded-full bg-muted-foreground" /> Waiting for your
              phone…
            </p>
          </div>
        )}

        {(step === 'qr' || step === 'sending') && pairing && match && (
          <div>
            <p className="text-[22px] leading-tight font-semibold">Which number is on your phone?</p>
            <p className="mt-1.5 text-[15px] text-muted-foreground">
              Pick the one it shows. That’s how this device knows it’s your phone.
            </p>
            <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="The number on your phone">
              {match.choices.map((c, i) => (
                <PairCode
                  key={c}
                  code={c}
                  selected={picked === i}
                  disabled={step === 'sending'}
                  onPick={() => setPicked(i)}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={step === 'sending'}
              onClick={() =>
                startOver(
                  'Nothing was sent. If your phone showed a different number, another device may have opened the code.',
                )
              }
              className="mt-3 flex h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold text-muted-foreground hover:text-foreground"
            >
              My phone shows a different number
            </button>
          </div>
        )}

        {paired && wallet.phone && (
          <div className="flex flex-col items-center pt-6 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-success-muted text-success">
              <Check className="size-8" />
            </span>
            <p className="mt-5 text-[22px] leading-tight font-semibold">Your second key is on your phone</p>
            <p className="mt-2 text-[15px] text-muted-foreground">
              {step === 'returning'
                ? 'Approve the move on your phone…'
                : `Paired ${formatWhen(wallet.phone.pairedAt)}. Every payment waits for your OK there.`}
            </p>
          </div>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {error && step !== 'intro' && <Notice tone="warning">{error}</Notice>}
          {step === 'intro' && (
            <PrimaryButton
              disabled={blocked}
              onClick={() => {
                fresh.current = true
                setError(null)
                setMatch(null)
                setPicked(null)
                setPairing(newPairing())
                setStep('qr')
              }}
            >
              {error ? 'Make a new code' : 'Pair a phone'}
            </PrimaryButton>
          )}
          {(step === 'qr' || step === 'sending') && match && (
            <PrimaryButton busy={step === 'sending'} disabled={picked === null} onClick={send}>
              {withLock('Move the second key')}
            </PrimaryButton>
          )}
          {step === 'done' && (
            <PrimaryButton onClick={() => sheets.open('send')}>Send a test payment</PrimaryButton>
          )}
          {paired && (
            <button
              type="button"
              disabled={step === 'returning'}
              onClick={moveBack}
              className="flex h-14 w-full items-center justify-center rounded-full bg-surface text-[17px] font-semibold hover:bg-surface-2 disabled:opacity-60"
            >
              Move it back to this device
            </button>
          )}
        </div>
      </div>
    </>
  )
}
