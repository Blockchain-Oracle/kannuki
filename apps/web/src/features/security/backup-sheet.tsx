'use client'

import { KeyRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import type { WalletSecrets } from '@/lib/chain/account'
import { PasskeyError } from '@/lib/keys/passkey'
import { openSecrets } from '@/lib/keys/session'
import { KEY_TWO_ON_PHONE } from '@/lib/keys/store'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/**
 * Show the 12 words and backup code (behind Face ID) to write down, then hide them and have two of the words and the
 * code's last group read back from the paper, and mark the backup saved. Mainnet waits on this.
 */
export function BackupSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { wallet, update } = useWallet()
  const sheets = useSheets()
  const [secrets, setSecrets] = useState<WalletSecrets | null>(null)
  const [check, setCheck] = useState('')
  // Two of the 12 words to read back, picked when the screen opens.
  const [picks] = useState(() => {
    const a = Math.floor(Math.random() * 12)
    let b = Math.floor(Math.random() * 11)
    if (b >= a) b++
    return [a, b].sort((x, y) => x - y)
  })
  const [wordChecks, setWordChecks] = useState<string[]>([])
  // First the words and the code are shown to write down; then they are hidden and read back from the paper.
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The words and code leave memory with the page, whichever way it closes.
  useEffect(() => () => setSecrets(null), [])

  async function reveal() {
    if (!wallet) return
    setBusy(true)
    setError(null)
    try {
      setSecrets(await openSecrets(wallet))
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed.'
          : 'The lock didn’t open.',
      )
    } finally {
      setBusy(false)
    }
  }

  const groups = secrets?.backupCode.split('-') ?? []
  const last = groups[groups.length - 1] ?? ''
  const words = secrets?.mnemonic.split(' ') ?? []
  // With key two on the phone, this device holds only the words: the backup code is the one saved before pairing.
  const onPhone = secrets?.backupCode === KEY_TWO_ON_PHONE
  // Real money waits on this check, so it asks for more than one group: two of the 12 words (picked when the
  // screen opens) and the code's last group, each read back from the paper.
  const wordsOk = picks.every((i, n) => wordChecks[n]?.trim().toLowerCase() === words[i])
  const ok = Boolean(secrets) && !onPhone && check.trim().toUpperCase() === last && wordsOk

  return (
    <>
      <SheetHeader
        title="Save your backup"
        onClose={() => {
          setSecrets(null)
          onClose()
        }}
      />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {!secrets ? (
          <>
            <KeyRound className="size-10" />
            <p className="mt-4 text-[17px]">
              Write down your 12 words and your backup code, and keep them in different places. Together they
              restore this wallet on any device.
            </p>
          </>
        ) : (
          <>
            {checking && !onPhone && (
              <p className="text-[17px]">
                Now read them back from your paper. They are hidden here on purpose.
              </p>
            )}
            <ol className={`grid grid-cols-3 gap-2 ${checking && !onPhone ? 'hidden' : ''}`}>
              {secrets.mnemonic.split(' ').map((w, i) => (
                <li // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list (a word can repeat)
                  key={`${i}-${w}`}
                  className="rounded-xl bg-surface px-3 py-2.5 text-[15px]"
                >
                  <span className="mr-1.5 text-muted-foreground tabular">{i + 1}</span>
                  {w}
                </li>
              ))}
            </ol>
            {onPhone ? (
              <div className="mt-4">
                <Notice tone="warning">
                  Your second key is on your phone, so this device can’t show the backup code. Use the one you
                  saved before pairing, or move the key back to see it here.
                </Notice>
              </div>
            ) : (
              <>
                <div className={checking ? 'hidden' : ''}>
                  <p className="mt-4 text-sm text-muted-foreground">Backup code</p>
                  <p className="mt-1 rounded-2xl bg-surface p-4 font-mono text-[15px] break-all">
                    {secrets.backupCode}
                  </p>
                  {secrets.previousBackupCode && (
                    <>
                      <p className="mt-4 text-sm text-muted-foreground">
                        Previous backup code: keep it until your lock change finishes
                      </p>
                      <p className="mt-1 rounded-2xl bg-warning-muted p-4 font-mono text-[15px] break-all">
                        {secrets.previousBackupCode}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Some accounts still open with this one. Finish in Security → Change lock.
                      </p>
                    </>
                  )}
                </div>
                <div className={checking ? '' : 'hidden'}>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {picks.map((i, n) => (
                      <label key={i} className="block">
                        <span className="text-sm text-muted-foreground">Word {i + 1}</span>
                        <input
                          value={wordChecks[n] ?? ''}
                          onChange={(e) =>
                            setWordChecks((w) => {
                              const next = [...w]
                              next[n] = e.target.value
                              return next
                            })
                          }
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="mt-3 block">
                    <span className="text-sm text-muted-foreground">Type the backup code’s last group</span>
                    <input
                      value={check}
                      onChange={(e) => setCheck(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-[17px] outline-none focus:ring-2 focus:ring-ring"
                    />
                  </label>
                </div>
              </>
            )}
          </>
        )}
        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="error">{error}</Notice>}
          {!secrets ? (
            <PrimaryButton busy={busy} onClick={reveal}>
              {withLock('Show')}
            </PrimaryButton>
          ) : onPhone ? (
            <PrimaryButton
              onClick={() => {
                setSecrets(null)
                onClose()
              }}
            >
              Done
            </PrimaryButton>
          ) : !checking ? (
            <PrimaryButton onClick={() => setChecking(true)}>I wrote them down</PrimaryButton>
          ) : (
            <>
              <PrimaryButton
                disabled={!ok}
                onClick={async () => {
                  await update({ backupSavedAt: new Date().toISOString() })
                  setSecrets(null)
                  // Came here from "Mainnet"? Go straight back to that switch.
                  if (sheets.params.next === 'mainnet') sheets.open('network', { go: 'mainnet' })
                  else onClose()
                }}
              >
                I saved them
              </PrimaryButton>
              <button
                type="button"
                onClick={() => setChecking(false)}
                className="h-11 w-full text-sm font-semibold text-link"
              >
                Show them again
              </button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
