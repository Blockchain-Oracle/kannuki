'use client'

/**
 * First run (product-fidelity/flows.md §1):
 *   Quick start — one Face ID prompt → wallet sealed → starter test QOR → key two registered → Home, Protected.
 *   Step by step — the 12 words and backup code shown and checked first, then the same.
 *   I have a wallet — 12 words + backup code, checked against the chain's record, then a new lock on this device.
 * No PRF in this browser → "Use your phone" or "Lock to this browser" (never a wall).
 */
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  KeyRound,
  PenLine,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { Qr } from '@/components/wallet/qr'
import {
  isValidBackupCode,
  isValidWords,
  newWalletSecrets,
  normaliseBackupCode,
  normaliseWords,
  protectedAccount,
  type UnifiedAccount,
  type WalletSecrets,
} from '@/lib/chain/account'
import { NETWORKS } from '@/lib/chain/network'
import { ensureProtected, lockState } from '@/lib/chain/protect'
import { accountSequence } from '@/lib/chain/tx'
import { PasskeyError } from '@/lib/keys/passkey'
import { createWallet, discoverAccounts } from '@/lib/keys/session'
import { saveWallet } from '@/lib/keys/store'
import { leaveTo, SITE, siteOrigin } from '@/lib/nav'
import { Lock, useLockName } from '@/lib/wallet/lock-label'
import { LOOK_KEY, useWallet } from '@/lib/wallet/wallet-context'
import { Notice, OptionRow, PrimaryButton, SecondaryButton, StartFrame } from './ui'

type Step =
  | { name: 'welcome' }
  | { name: 'words'; secrets: WalletSecrets }
  | { name: 'words-check'; secrets: WalletSecrets }
  | { name: 'code'; secrets: WalletSecrets }
  | { name: 'restore' }
  | { name: 'no-prf'; secrets?: WalletSecrets; backupSaved?: boolean; cancelled?: boolean }
  | { name: 'setup'; account: UnifiedAccount }
  | { name: 'done'; hash: string | null }

type SetupPhase = 'funds' | 'waiting' | 'protecting' | 'needs-funds' | 'error'

const net = NETWORKS.testnet

export function StartFlow() {
  const lock = useLockName()
  const router = useRouter()
  const { setWallet, wallet: existing, status, lookOnly } = useWallet()
  // One wallet creation at a time (two buttons racing would write two different wallets to the same record).
  const creating = useRef(false)
  // Set once this visit made the wallet itself, so the "already have one" screen doesn't replace its own setup.
  const madeHere = useRef(false)
  const [step, setStep] = useState<Step>({ name: 'welcome' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<SetupPhase>('funds')

  async function makeWallet(kind: 'passkey' | 'browser', secrets?: WalletSecrets, backupSaved?: boolean) {
    if (creating.current) return
    creating.current = true
    setBusy(true)
    setError(null)
    try {
      const made = await createWallet({
        lock: kind,
        network: 'testnet',
        secrets,
        backupSaved,
        label: 'Kannuki wallet',
      })
      madeHere.current = true
      setWallet(made.wallet)
      if (secrets) {
        // A restored wallet: its other accounts are found again by their trace on testnet or mainnet.
        const more = await discoverAccounts(secrets).catch(() => [])
        if (more.length) {
          const withMore = { ...made.wallet, accounts: [...made.wallet.accounts, ...more] }
          await saveWallet(withMore)
          setWallet(withMore)
        }
      }
      await setUp(made.account)
    } catch (e) {
      if (e instanceof PasskeyError && (e.kind === 'no-prf' || e.kind === 'unsupported')) {
        setStep({ name: 'no-prf', secrets, backupSaved })
      } else if (e instanceof PasskeyError && e.kind === 'cancelled') {
        // Closed, or a browser with no passkey provider (it reports the same): never a dead end.
        setStep({ name: 'no-prf', secrets, backupSaved, cancelled: true })
      } else {
        setError(e instanceof Error ? e.message : 'Something went wrong making the lock.')
      }
    } finally {
      creating.current = false
      setBusy(false)
    }
  }

  /** Starter funds, then key two registered the moment they land (rule R5), with the account still in memory. */
  async function setUp(account: UnifiedAccount) {
    setStep({ name: 'setup', account })
    if ((await lockState(net, account)) === 'ours') {
      setStep({ name: 'done', hash: null })
      return
    }
    setPhase('funds')
    if (!(await accountSequence(net, account.cosmos))) {
      const res = await fetch('/api/starter', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ address: account.cosmos }),
      }).catch(() => null)
      if (!res?.ok) {
        setPhase('needs-funds')
        return
      }
      setPhase('waiting')
      for (let i = 0; i < 40 && !(await accountSequence(net, account.cosmos)); i++) {
        await new Promise((r) => setTimeout(r, 1500))
      }
    }
    setPhase('protecting')
    const result = await ensureProtected(net, account)
    if (result.state === 'protected') setStep({ name: 'done', hash: result.hash })
    else if (result.state === 'needs-funds') setPhase('needs-funds')
    else setPhase('error')
  }

  // A wallet already lives in this browser: never make or restore another over it from here (that would lose it
  // without its backup). Removing it is a deliberate step in Settings, with its own warning.
  if (status === 'ready' && existing && !lookOnly && !madeHere.current) {
    return (
      <StartFrame>
        <GateMark className="size-11" />
        <h1 className="mt-6 font-display text-[32px] leading-[1.05]">This browser already has your wallet</h1>
        <p className="mt-4 text-[17px] text-muted-foreground">
          To make or restore a different one here, first remove this one in Settings. Keep its 12 words and
          backup code: they’re the way back.
        </p>
        <div className="mt-auto space-y-3 pt-10">
          <PrimaryButton onClick={() => router.replace('/app')}>Open my wallet</PrimaryButton>
        </div>
      </StartFrame>
    )
  }

  if (step.name === 'welcome') {
    return (
      <StartFrame progress={0.1}>
        <h1 className="font-display text-[34px] leading-[1.05]">Make your wallet</h1>
        <p className="mt-3 text-[17px] text-muted-foreground">About ten seconds. Nothing to install.</p>
        <div className="mt-7 space-y-3">
          <div className="rounded-3xl bg-surface p-5">
            <p className="text-[17px] font-semibold">New wallet</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              One tap with {lock} and you’re in. You write down your backup afterwards, from Home.
            </p>
            <PrimaryButton className="mt-4" busy={busy} onClick={() => makeWallet('passkey')}>
              Create my wallet
            </PrimaryButton>
          </div>
          <OptionRow
            title="Show me my 12 words first"
            line="The careful way: write everything down before the wallet opens."
            disabled={busy}
            onClick={() => setStep({ name: 'words', secrets: newWalletSecrets() })}
          />
          <OptionRow
            title="I already have a Kannuki wallet"
            line="Bring it back with your 12 words and backup code."
            disabled={busy}
            onClick={() => setStep({ name: 'restore' })}
          />
          <OptionRow
            title="Just looking"
            line="Open our public wallet. Nothing to set up."
            disabled={busy}
            onClick={() => {
              sessionStorage.setItem(LOOK_KEY, '1')
              leaveTo('/app')
            }}
          />
        </div>
        {error && (
          <div className="mt-4">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </StartFrame>
    )
  }

  if (step.name === 'words')
    return (
      <WordsStep
        secrets={step.secrets}
        onBack={() => setStep({ name: 'welcome' })}
        onNext={() => setStep({ name: 'words-check', secrets: step.secrets })}
      />
    )
  if (step.name === 'words-check')
    return (
      <WordsCheck
        secrets={step.secrets}
        onBack={() => setStep({ name: 'words', secrets: step.secrets })}
        onNext={() => setStep({ name: 'code', secrets: step.secrets })}
      />
    )
  if (step.name === 'code')
    return (
      <CodeStep
        secrets={step.secrets}
        onBack={() => setStep({ name: 'words', secrets: step.secrets })}
        busy={busy}
        error={error}
        onNext={() => makeWallet('passkey', step.secrets, true)}
      />
    )
  if (step.name === 'restore')
    return (
      <RestoreStep
        onBack={() => setStep({ name: 'welcome' })}
        busy={busy}
        error={error}
        onRestore={(s) => makeWallet('passkey', s, true)}
        setError={setError}
      />
    )

  if (step.name === 'no-prf') {
    const here = typeof window !== 'undefined' ? `${siteOrigin()}/start` : `${SITE}/start`
    // Already on a phone: "scan this with your phone" makes no sense, so the QR card only shows on larger screens.
    const onPhone =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 767px)').matches
    return (
      <StartFrame progress={0.8} onBack={busy ? undefined : () => setStep({ name: 'welcome' })}>
        <h1 className="font-display text-[30px] leading-[1.1]">
          {step.cancelled ? 'The lock wasn’t made' : 'This browser can’t lock your wallet with a passkey'}
        </h1>
        <p className="mt-3 text-muted-foreground">
          {step.cancelled
            ? 'Nothing was created. Try again, or, if this browser has no passkeys, choose another way.'
            : 'Safari does, and so does Chrome with iCloud Keychain or Google Password Manager. Or carry on another way.'}
        </p>
        <div className={`mt-6 items-center gap-4 rounded-3xl bg-surface p-4 ${onPhone ? 'hidden' : 'flex'}`}>
          <Qr value={here} size={96} label="Open Kannuki on your phone" />
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <Smartphone className="size-4" /> Use your phone
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Scan to make your wallet there, locked with its Face ID or fingerprint.
            </p>
          </div>
        </div>
        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="error">{error}</Notice>}
          {step.cancelled && (
            <PrimaryButton busy={busy} onClick={() => makeWallet('passkey', step.secrets, step.backupSaved)}>
              Try <Lock /> again
            </PrimaryButton>
          )}
          {step.cancelled ? (
            <SecondaryButton
              disabled={busy}
              onClick={() => makeWallet('browser', step.secrets, step.backupSaved)}
            >
              Lock it to this browser instead
            </SecondaryButton>
          ) : (
            <>
              <PrimaryButton
                busy={busy}
                onClick={() => makeWallet('browser', step.secrets, step.backupSaved)}
              >
                Lock it to this browser
              </PrimaryButton>
              <button
                type="button"
                disabled={busy}
                onClick={() => makeWallet('passkey', step.secrets, step.backupSaved)}
                className="w-full py-2 text-sm font-semibold text-link"
              >
                Try the passkey again
              </button>
            </>
          )}
          <p className="text-center text-xs text-muted-foreground">
            Your 12 words alone still can’t move anything. You can move to Face ID or a fingerprint later.
          </p>
        </div>
      </StartFrame>
    )
  }

  if (step.name === 'setup') {
    const rows: { key: SetupPhase | 'lock'; label: string }[] = [
      { key: 'lock', label: 'Lock made' },
      { key: 'funds', label: 'Getting free test QOR' },
      { key: 'protecting', label: 'Registering your second key' },
    ]
    const doneUpTo = phase === 'protecting' ? 2 : phase === 'error' ? 2 : 1
    const activeRow = phase === 'funds' || phase === 'waiting' ? 1 : phase === 'protecting' ? 2 : -1
    return (
      <StartFrame progress={phase === 'protecting' ? 0.95 : 0.88}>
        <h1 className="font-display text-[30px] leading-[1.1]">Setting up your wallet</h1>
        <ul className="mt-8 space-y-4">
          {rows.map((r, i) => {
            const done = i < doneUpTo
            const active = i === activeRow
            const stuck = phase === 'needs-funds' && i === 1
            return (
              <li key={r.key} className="flex items-center gap-3 text-[17px]">
                <span
                  className={`grid size-7 place-items-center rounded-full ${done ? 'bg-success text-on-success' : stuck ? 'bg-warning-muted text-warning' : active ? 'bg-surface-2' : 'bg-surface'}`}
                >
                  {done ? (
                    <Check className="size-4" />
                  ) : stuck ? (
                    '!'
                  ) : active ? (
                    <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : null}
                </span>
                <span className={done || active || stuck ? '' : 'text-muted-foreground'}>{r.label}</span>
              </li>
            )
          })}
        </ul>
        {phase === 'needs-funds' && (
          <div className="mt-8 space-y-3">
            <Notice tone="warning">
              Free test QOR isn’t available right now. Your wallet is ready: it gets protected as soon as any
              QOR arrives.
            </Notice>
            <PrimaryButton onClick={() => router.push('/app')}>Open my wallet</PrimaryButton>
          </div>
        )}
        {phase === 'error' && (
          <div className="mt-8 space-y-3">
            <Notice tone="error">
              The chain didn’t accept the registration. Your wallet will retry from Home.
            </Notice>
            <PrimaryButton onClick={() => router.push('/app')}>Open my wallet</PrimaryButton>
          </div>
        )}
      </StartFrame>
    )
  }

  // done
  return (
    <StartFrame progress={1}>
      <div className="grid size-16 place-items-center rounded-full bg-success-muted">
        <ShieldCheck className="size-8 text-success" />
      </div>
      <h1 className="mt-6 font-display text-[40px] leading-none">Protected.</h1>
      <p className="mt-4 text-[17px] text-muted-foreground">
        Your second key is on QoreChain. From now on the chain refuses anything signed with your 12 words
        alone.
      </p>
      {step.hash && (
        <a
          href={net.explorerTx(step.hash)}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1 font-mono text-xs text-link"
        >
          {step.hash.slice(0, 16)}… <ExternalLink className="size-3" />
        </a>
      )}
      <div className="mt-auto pt-10">
        <PrimaryButton onClick={() => router.push('/app')}>Open my wallet</PrimaryButton>
      </div>
    </StartFrame>
  )
}

function WordsStep({
  secrets,
  onBack,
  onNext,
}: {
  secrets: WalletSecrets
  onBack: () => void
  onNext: () => void
}) {
  const words = secrets.mnemonic.split(' ')
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(secrets.mnemonic)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <StartFrame progress={0.35} onBack={onBack}>
      <h1 className="font-display text-[30px] leading-[1.1]">Your 12 words</h1>
      <p className="mt-2 text-muted-foreground">
        Write them down in order. With your backup code they restore this wallet anywhere.
      </p>
      <div className="relative mt-6 overflow-hidden rounded-2xl">
        <ol className={`grid grid-cols-3 gap-2 ${shown ? '' : 'blur-md select-none'}`}>
          {words.map((w, i) => (
            <li // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list (a word can repeat)
              key={`${i}-${w}`}
              className="rounded-xl bg-surface px-3 py-2.5 text-[15px]"
            >
              <span className="mr-1.5 text-muted-foreground tabular">{i + 1}</span>
              {w}
            </li>
          ))}
        </ol>
        {!shown && (
          <button
            type="button"
            onClick={() => setShown(true)}
            className="absolute inset-0 grid place-items-center"
          >
            <span className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              Show my 12 words
            </span>
          </button>
        )}
      </div>
      {shown && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={copy}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold transition-colors hover:bg-surface-2"
          >
            {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={() => setShown(false)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold transition-colors hover:bg-surface-2"
          >
            <EyeOff className="size-4" /> Hide
          </button>
        </div>
      )}
      <ul className="mt-6 space-y-2.5 text-sm text-muted-foreground">
        <li className="flex gap-2.5">
          <PenLine className="mt-0.5 size-4 shrink-0" /> On paper is best. A screenshot or a notes app can
          leak.
        </li>
        <li className="flex gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" /> Once your wallet is protected, the words alone
          can’t move your coins: your second key isn’t in them.
        </li>
        <li className="flex gap-2.5">
          <Ban className="mt-0.5 size-4 shrink-0" /> Kannuki never asks for them on a website, in a chat or by
          email.
        </li>
      </ul>
      <div className="mt-auto pt-8">
        {!shown && (
          <p className="mb-3 text-center text-sm text-muted-foreground">Show your words to carry on.</p>
        )}
        <PrimaryButton disabled={!shown} onClick={onNext}>
          I saved them
        </PrimaryButton>
      </div>
    </StartFrame>
  )
}

function WordsCheck({
  secrets,
  onBack,
  onNext,
}: {
  secrets: WalletSecrets
  onBack: () => void
  onNext: () => void
}) {
  const words = secrets.mnemonic.split(' ')
  const [a, b] = useMemo(() => {
    const first = Math.floor(Math.random() * 6)
    return [first, 6 + Math.floor(Math.random() * 6)]
  }, [])
  const [va, setVa] = useState('')
  const [vb, setVb] = useState('')
  const ok = va.trim().toLowerCase() === words[a] && vb.trim().toLowerCase() === words[b]
  return (
    <StartFrame progress={0.55} onBack={onBack}>
      <h1 className="font-display text-[30px] leading-[1.1]">Check two words</h1>
      <div className="mt-6 space-y-3">
        {[
          [a, va, setVa],
          [b, vb, setVb],
        ].map(([i, v, set]) => (
          <label key={String(i)} className="block">
            <span className="text-sm text-muted-foreground">Word {(i as number) + 1}</span>
            <input
              value={v as string}
              onChange={(e) => (set as (s: string) => void)(e.target.value)}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        ))}
      </div>
      <div className="mt-auto pt-8">
        <PrimaryButton disabled={!ok} onClick={onNext}>
          Continue
        </PrimaryButton>
      </div>
    </StartFrame>
  )
}

function CodeStep({
  secrets,
  onBack,
  onNext,
  busy,
  error,
}: {
  secrets: WalletSecrets
  onBack: () => void
  onNext: () => void
  busy: boolean
  error: string | null
}) {
  const groups = secrets.backupCode.split('-')
  const [check, setCheck] = useState('')
  const last = groups[groups.length - 1]
  const ok = check.trim().toUpperCase() === last
  return (
    <StartFrame progress={0.75} onBack={onBack}>
      <h1 className="flex items-center gap-2 font-display text-[30px] leading-[1.1]">
        <KeyRound className="size-6" /> Your backup code
      </h1>
      <p className="mt-2 text-muted-foreground">
        It restores your second key if you lose this device. Keep it apart from your 12 words: together they
        open everything.
      </p>
      <p className="mt-6 rounded-2xl bg-surface p-4 font-mono text-[15px] leading-relaxed break-all">
        {secrets.backupCode}
      </p>
      <label className="mt-6 block">
        <span className="text-sm text-muted-foreground">Type its last group to check you have it</span>
        <input
          value={check}
          onChange={(e) => setCheck(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-[17px] outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      <div className="mt-auto space-y-3 pt-8">
        {error && <Notice tone="error">{error}</Notice>}
        <PrimaryButton disabled={!ok} busy={busy} onClick={onNext}>
          Lock it with <Lock />
        </PrimaryButton>
      </div>
    </StartFrame>
  )
}

function RestoreStep({
  onBack,
  onRestore,
  busy,
  error,
  setError,
}: {
  onBack: () => void
  onRestore: (s: WalletSecrets) => void
  busy: boolean
  error: string | null
  setError: (e: string | null) => void
}) {
  const [words, setWords] = useState('')
  const [code, setCode] = useState('')
  const [checking, setChecking] = useState(false)
  const wordsOk = isValidWords(words)
  const codeOk = isValidBackupCode(code)

  async function go() {
    setChecking(true)
    setError(null)
    try {
      const secrets = { mnemonic: normaliseWords(words), backupCode: normaliseBackupCode(code) }
      const account = await protectedAccount(secrets)
      // Testnet and mainnet each hold their own record of this account's key two: the code has to match both,
      // and a network that can't be asked stops the restore (a wrong code must never be registered by mistake).
      for (const n of Object.values(NETWORKS)) {
        const state = await lockState(n, account).catch(() => 'unreachable' as const)
        if (state === 'unreachable') {
          setError(
            `QoreChain ${n.id === 'mainnet' ? 'Mainnet' : 'Testnet'} didn’t answer, so the backup code couldn’t be checked. Try again in a moment.`,
          )
          return
        }
        if (state === 'other') {
          setError(
            `This backup code doesn’t match the lock this account has on ${n.id === 'mainnet' ? 'Mainnet' : 'Testnet'}. Check the code, or the words. If you changed your lock, use the newest code.`,
          )
          return
        }
      }
      onRestore(secrets)
    } finally {
      setChecking(false)
    }
  }

  return (
    <StartFrame progress={0.5} onBack={onBack}>
      <h1 className="font-display text-[30px] leading-[1.1]">Restore your wallet</h1>
      <p className="mt-2 text-muted-foreground">
        Your 12 words and your backup code. A new <Lock noun /> lock is made on this device.
      </p>
      <label className="mt-6 block">
        <span className="text-sm text-muted-foreground">12 words</span>
        <textarea
          value={words}
          onChange={(e) => setWords(e.target.value)}
          rows={3}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          className="mt-1 w-full rounded-xl bg-surface p-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      <label className="mt-4 block">
        <span className="text-sm text-muted-foreground">Backup code</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="QRC1-…"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-[15px] outline-none focus:ring-2 focus:ring-ring"
        />
      </label>
      {words && !wordsOk && <p className="mt-2 text-sm text-warning">These aren’t 12 valid words yet.</p>}
      {code && !codeOk && (
        <p className="mt-2 text-sm text-warning">
          The code’s checksum doesn’t match: a character may be mistyped.
        </p>
      )}
      <div className="mt-auto space-y-3 pt-8">
        {error && <Notice tone="error">{error}</Notice>}
        <PrimaryButton disabled={!wordsOk || !codeOk} busy={busy || checking} onClick={go}>
          Restore and lock with <Lock />
        </PrimaryButton>
      </div>
    </StartFrame>
  )
}
