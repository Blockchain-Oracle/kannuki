'use client'

/**
 * Phone approval (the optional second device). Pair: this page shows a QR (the link carries an encryption key in its
 * #fragment) and four words; the phone shows the same words; on "They match", key two goes to the phone over the
 * encrypted line, the phone locks it with its own Face ID, and only then does this device drop its copy. From then on
 * every transaction is prepared here and signed with key two on the phone. Move back: the phone approves and returns
 * key two here.
 */
import { useQuery } from '@tanstack/react-query'
import { Check, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Qr } from '@/components/wallet/qr'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { keyTwoStatus } from '@/lib/chain/reads'
import { formatWhen } from '@/lib/format'
import { lockChangeUnfinished } from '@/lib/keys/rotate'
import { openLock, reseal } from '@/lib/keys/session'
import { KEY_TWO_ON_PHONE, saveWallet } from '@/lib/keys/store'
import { siteOrigin } from '@/lib/nav'
import { newPairing, PairChannel, type Pairing, pairingLink, pairWords } from '@/lib/pair/channel'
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
  const [words, setWords] = useState<string[]>([])
  const [seen, setSeen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const channel = useRef<PairChannel | null>(null)
  const resolver = useRef<((m: string) => void) | null>(null)

  useEffect(() => {
    if (!pairing) return
    pairWords(pairing.key).then(setWords)
    const ch = new PairChannel(pairing, 'laptop')
    channel.current = ch
    return ch.listen((m) => {
      if (m.t === 'hello') setSeen(true)
      if (m.t === 'stored') resolver.current?.('stored')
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
      resolver.current = (m) => (m.startsWith(what) ? resolve(m) : undefined)
      setTimeout(() => reject(new Error('Your phone didn’t answer. Nothing changed.')), 3 * 60_000)
    })

  async function send() {
    if (!wallet || !pairing || !channel.current) return
    setStep('sending')
    setError(null)
    try {
      const { secrets, kek } = await openLock(wallet)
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
        phone: { channel: pairing.channel, key: pairing.key, pairedAt: new Date().toISOString() },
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
      setPairing(p)
      const ch = new PairChannel(p, 'laptop')
      channel.current = ch
      const answer = until('returned:')
      await ch.send({ t: 'return-request' })
      const code = (await answer).slice('returned:'.length)
      const { secrets, kek } = await openLock(wallet)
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
      setError(e instanceof Error ? e.message : 'Key two is still on your phone.')
    }
  }

  const blocked =
    lockChangeUnfinished(wallet) ||
    !wallet.backupSavedAt ||
    unprotected.isPending ||
    (unprotected.data?.length ?? 0) > 0

  return (
    <>
      <SheetHeader title="Phone approval" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {step === 'intro' && (
          <>
            <Smartphone className="size-10" />
            <p className="mt-4 text-[17px]">
              Keep your second key on your phone instead. This device prepares payments; your phone shows what
              each one does and you approve it there, behind the phone’s own lock.
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
              <li>
                · Someone with this laptop and your 12 words still can’t move a coin without your phone.
              </li>
              <li>· Keep the approvals page open on your phone while you use Kannuki here.</li>
              <li>· Your paper backup code still restores key two if you lose the phone.</li>
            </ul>
            {!wallet.backupSavedAt && (
              <Notice tone="warning">
                Save your backup code first: after this, it’s the way back if the phone is lost.{' '}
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
                Protect {unprotected.data?.join(', ')} first: key two has to be registered from this device.{' '}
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

        {(step === 'qr' || step === 'sending') && pairing && (
          <div className="flex flex-col items-center">
            <p className="text-center text-[15px]">Scan with your phone’s camera</p>
            <div className="mt-4">
              <Qr
                value={pairingLink(siteOrigin(), pairing)}
                size={220}
                label="Pairing code for your phone"
                logo="/tokens/qor.png"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard
                  .writeText(pairingLink(siteOrigin(), pairing))
                  .then(() => setCopied(true))
              }
              className="mt-3 text-sm font-semibold text-link"
            >
              {copied ? 'Link copied: open it on your phone' : 'Copy the link instead'}
            </button>
            <p className="mt-4 text-sm text-muted-foreground">Your phone will show:</p>
            <p className="mt-1 rounded-2xl bg-surface px-4 py-3 text-center text-[19px] font-semibold tracking-wide">
              {words.join(' · ')}
            </p>
            <p className={`mt-4 text-sm ${seen ? 'text-success' : 'text-muted-foreground'}`}>
              {seen ? 'Your phone is connected. Do its words match these?' : 'Waiting for your phone…'}
            </p>
          </div>
        )}

        {step === 'done' && (
          <Notice tone="success">Paired. Key two is on your phone now; approve each payment there.</Notice>
        )}

        {(step === 'paired' || step === 'returning') && wallet.phone && (
          <>
            <div className="flex items-center gap-3 rounded-3xl bg-success-muted p-5 text-success">
              <Check className="size-6" />
              <span>
                <span className="block font-semibold">Key two is on your phone</span>
                <span className="block text-sm">
                  Paired {formatWhen(wallet.phone.pairedAt)}. Keep its approvals page open.
                </span>
              </span>
            </div>
            {step === 'returning' && (
              <p className="mt-4 text-center text-sm text-muted-foreground">
                Approve the move on your phone…
              </p>
            )}
          </>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="warning">{error}</Notice>}
          {step === 'intro' && (
            <PrimaryButton
              disabled={blocked}
              onClick={() => {
                setPairing(newPairing())
                setSeen(false)
                setStep('qr')
              }}
            >
              Pair a phone
            </PrimaryButton>
          )}
          {(step === 'qr' || step === 'sending') && (
            <PrimaryButton busy={step === 'sending'} disabled={!seen} onClick={send}>
              {withLock('They match: move key two')}
            </PrimaryButton>
          )}
          {step === 'done' && <PrimaryButton onClick={onClose}>Done</PrimaryButton>}
          {(step === 'paired' || step === 'returning') && (
            <button
              type="button"
              disabled={step === 'returning'}
              onClick={moveBack}
              className="flex h-14 w-full items-center justify-center rounded-full bg-surface text-[17px] font-semibold hover:bg-surface-2 disabled:opacity-60"
            >
              Move key two back to this device
            </button>
          )}
        </div>
      </div>
    </>
  )
}
