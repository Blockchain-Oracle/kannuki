'use client'

/**
 * Change lock: give every account a new key two and a new backup code (lib/keys/rotate.ts has the order that never
 * strands an account). Steps: why → Face ID, each account's current key checked against the chain → the new code,
 * written down and checked → each account moved on chain, with its own status → done, the old code gone.
 */
import { Check, ExternalLink, KeyRound, Loader2, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { protectedAccount } from '@/lib/chain/account'
import { NETWORKS, type NetworkId } from '@/lib/chain/network'
import { lockState } from '@/lib/chain/protect'
import { PasskeyError } from '@/lib/keys/passkey'
import {
  beginLockChange,
  finishLockChange,
  type LockChange,
  lockChangeUnfinished,
  markMovedOn,
  moveAccount,
} from '@/lib/keys/rotate'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type Step = 'intro' | 'code' | 'moving' | 'done'
type Row = {
  index: number
  name: string
  state: 'waiting' | 'moving' | 'moved' | 'skipped' | 'failed'
  note?: string
  hash?: string
  /** The network the linked transaction is on (each network is moved by its own transaction). */
  hashNet?: NetworkId
}

/** Every network keeps its own record of an account's key two; a lock change has to reach all of them. */
const EVERY = Object.values(NETWORKS)
const label = (id: NetworkId) => (id === 'mainnet' ? 'Mainnet' : 'Testnet')

export function LockSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { wallet, net, setWallet } = useWallet()
  const sheets = useSheets()
  const [step, setStep] = useState<Step>('intro')
  const [change, setChange] = useState<LockChange | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [check, setCheck] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!wallet) return null
  const resuming = lockChangeUnfinished(wallet)
  const groups = change?.secrets.backupCode.split('-') ?? []
  const last = groups[groups.length - 1] ?? ''

  async function start() {
    // Changing the lock re-derives key two from a new code here, which can't happen while key two is on the phone.
    if (!wallet || wallet.phone) return
    setBusy(true)
    setError(null)
    try {
      // Before anything changes: the keys this wallet holds must be the ones on chain (a wrong code stops here).
      const opened = await beginLockChange(wallet)
      const { mnemonic, previousBackupCode } = opened.secrets
      const mismatched: string[] = []
      for (const a of opened.wallet.accounts.filter((x) => x.onPreviousCode)) {
        const old = await protectedAccount(
          { mnemonic, backupCode: previousBackupCode ?? opened.secrets.backupCode },
          a.index,
        )
        const next = await protectedAccount({ mnemonic, backupCode: opened.secrets.backupCode }, a.index)
        // On testnet and on mainnet: a network that already moved (a change being resumed) holds the new key.
        for (const n of EVERY) {
          if (a.movedOn?.includes(n.id)) continue
          if ((await lockState(n, old)) === 'other' && (await lockState(n, next)) !== 'ours')
            mismatched.push(`${a.name} on ${label(n.id)}`)
        }
      }
      setWallet(opened.wallet)
      setChange(opened)
      if (mismatched.length) {
        setError(
          `${mismatched.join(', ')}: a different second key is on chain than this wallet holds. Nothing was changed on chain.`,
        )
        return
      }
      setRows(
        opened.wallet.accounts.map((a) => ({
          index: a.index,
          name: a.name,
          state: a.onPreviousCode ? 'waiting' : 'moved',
        })),
      )
      setStep('code')
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing changed.'
          : 'The lock didn’t open.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function moveAll() {
    if (!change) return
    setStep('moving')
    let current = change
    for (const row of rows) {
      if (row.state === 'moved') continue
      setRows((rs) => rs.map((r) => (r.index === row.index ? { ...r, state: 'moving', note: undefined } : r)))
      try {
        // The network on screen first, then the other one: the account is done only when both hold the new key
        // (or hold none yet). Until then the old code stays sealed and keeps signing where the account hasn't moved.
        const order = [net, ...EVERY.filter((n) => n.id !== net.id)]
        const movedOn: NetworkId[] = []
        let hash: string | undefined
        let hashNet: NetworkId | undefined
        let stopped: string | null = null
        for (const n of order) {
          if (current.wallet.accounts.find((a) => a.index === row.index)?.movedOn?.includes(n.id)) continue
          const res = await moveAccount(n, current, row.index)
          if (res.state === 'moved' || res.state === 'not-registered') {
            current = await markMovedOn(current, row.index, n.id, res.publicKeyHex)
            if (res.state === 'moved') {
              movedOn.push(n.id)
              if (res.hash && !hash) {
                hash = res.hash
                hashNet = n.id
              }
            }
            continue
          }
          const why =
            res.state === 'other-key'
              ? 'A different second key is on chain for this account.'
              : (('refusal' in res.outcome
                  ? CONDITIONS[res.outcome.refusal.condition as keyof typeof CONDITIONS]?.copy
                  : null) ?? 'The chain refused it.')
          stopped = `${label(n.id)}: ${why} Your old backup code still opens this account there until this finishes.`
          break
        }
        const note = stopped
          ? stopped
          : movedOn.length === 0
            ? 'No key on chain yet: the new one registers with its first transaction.'
            : `New key on chain: ${movedOn.map(label).join(' and ')}`
        setRows((rs) =>
          rs.map((r) =>
            r.index === row.index
              ? {
                  ...r,
                  state: stopped ? 'failed' : movedOn.length ? 'moved' : 'skipped',
                  hash,
                  hashNet,
                  note,
                }
              : r,
          ),
        )
      } catch (e) {
        setRows((rs) =>
          rs.map((r) =>
            r.index === row.index
              ? { ...r, state: 'failed', note: e instanceof Error ? e.message : 'Failed.' }
              : r,
          ),
        )
      }
    }
    setChange(current)
    setWallet(current.wallet)
    const finished = await finishLockChange(current)
    if (finished) {
      setWallet(finished)
      setStep('done')
    }
  }

  const failed = rows.some((r) => r.state === 'failed')

  return (
    <>
      <SheetHeader title="Change lock" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {step === 'intro' && (
          <>
            <KeyRound className="size-10" />
            <p className="mt-4 text-[17px]">
              {resuming
                ? 'A lock change didn’t finish. Some accounts still use the old backup code. Continue to move them.'
                : 'Give every account a new second key and a new backup code. Use it if your backup code or a device might have been seen by someone else.'}
            </p>
            <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
              <li>· Your 12 words stay the same.</li>
              <li>
                · The old backup code stops working once every account has moved, on testnet and mainnet.
              </li>
              <li>· Keep the old code until every account shows a tick.</li>
              <li>· Each protected account sends one transaction (about 0.05 test QOR).</li>
            </ul>
          </>
        )}

        {step === 'code' && change && (
          <>
            <p className="text-sm text-muted-foreground">Your new backup code</p>
            <p className="mt-2 rounded-2xl bg-surface p-4 text-center font-mono text-[17px] leading-relaxed break-all">
              {groups.map((g, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed, ordered groups of one code
                <span key={i} className="mr-1.5 inline-block">
                  {g}
                </span>
              ))}
            </p>
            <p className="mt-3 text-sm">
              Write it down on paper, away from your 12 words. Without it, a new device can’t get your second
              key back.
            </p>
            <label className="mt-5 block">
              <span className="text-sm text-muted-foreground">Type its last group to confirm</span>
              <input
                value={check}
                onChange={(e) => setCheck(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-[17px] outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </>
        )}

        {(step === 'moving' || step === 'done') && (
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.index} className="flex items-start gap-3 rounded-2xl bg-surface p-4">
                <span className="mt-0.5">
                  {r.state === 'moving' ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : r.state === 'moved' || r.state === 'skipped' ? (
                    <Check className="size-5 text-success" />
                  ) : r.state === 'failed' ? (
                    <X className="size-5 text-error" />
                  ) : (
                    <span className="block size-5 rounded-full border-2 border-muted-foreground/40" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {r.note ??
                      (r.state === 'moved'
                        ? 'New key on chain'
                        : r.state === 'moving'
                          ? 'Moving…'
                          : r.state === 'waiting'
                            ? 'Waiting'
                            : '')}
                  </span>
                  {r.hash && (
                    <a
                      href={NETWORKS[r.hashNet ?? net.id].explorerTx(r.hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-sm text-link"
                    >
                      View transaction <ExternalLink className="size-3" />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {step === 'done' && (
          <div className="mt-3">
            <Notice tone="success">
              Done. Every account has its new second key, and the old backup code no longer works.{' '}
              <button type="button" onClick={() => sheets.open('backup')} className="font-semibold underline">
                See the new backup code
              </button>
            </Notice>
          </div>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="error">{error}</Notice>}
          {step === 'intro' && wallet.phone && (
            <Notice tone="warning">
              Your second key is on your phone. Move it back to this device to change the lock.{' '}
              <button type="button" onClick={() => sheets.open('phone')} className="font-semibold underline">
                Phone approval
              </button>
            </Notice>
          )}
          {step === 'intro' && (
            <PrimaryButton busy={busy} disabled={Boolean(wallet.phone)} onClick={start}>
              {withLock(resuming ? 'Continue' : 'Start')}
            </PrimaryButton>
          )}
          {step === 'code' && (
            <PrimaryButton disabled={check.trim().toUpperCase() !== last} onClick={moveAll}>
              I wrote it down: move my accounts
            </PrimaryButton>
          )}
          {step === 'moving' && failed && !rows.some((r) => r.state === 'moving') && (
            <PrimaryButton onClick={moveAll}>
              <RotateCcw className="size-4" /> Try the rest again
            </PrimaryButton>
          )}
          {step === 'done' && <PrimaryButton onClick={onClose}>Done</PrimaryButton>}
        </div>
      </div>
    </>
  )
}
