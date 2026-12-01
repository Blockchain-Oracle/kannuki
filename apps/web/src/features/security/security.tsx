'use client'

import { Fingerprint, KeyRound, Laptop, ShieldQuestion } from 'lucide-react'
import { GateMark } from '@/components/brand/gate-mark'
import { formatWhen } from '@/lib/format'
import { useProtection } from '@/lib/queries'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Security: is this account protected, where its second key lives, and the backup. */
export function Security() {
  const { net, account, wallet } = useWallet()
  const sheets = useSheets()
  const p = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  if (!wallet || !account) return null
  const prot = p.data === 'protected'
  return (
    <div className="space-y-4 px-4 py-6">
      <h1 className="px-2 text-[28px] font-semibold">Security</h1>
      <div className={`rounded-3xl p-5 ${prot ? 'bg-success-muted' : 'bg-warning-muted'}`}>
        <GateMark
          className={`size-8 ${prot ? 'text-success' : 'text-warning'}`}
          barClassName={prot ? 'fill-success' : 'fill-warning/40'}
        />
        <p className={`mt-3 text-[22px] font-semibold ${prot ? 'text-success' : 'text-warning'}`}>
          {prot ? 'Protected' : p.data === 'other' ? 'A different lock is on chain' : 'Not protected yet'}
        </p>
        <p className="mt-1 text-sm">
          {prot
            ? 'Every transaction needs your 12 words and your second key. The chain refuses the words alone.'
            : 'Your 12 words alone can still move this account until the second key is registered.'}
        </p>
        {!prot && p.data !== 'other' && (
          <button
            type="button"
            onClick={() => sheets.open('protect')}
            className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Protect now
          </button>
        )}
      </div>
      {prot && (
        <button
          type="button"
          onClick={() => sheets.open('self-test')}
          className="flex w-full items-center gap-3 rounded-3xl bg-surface p-4 text-left hover:bg-surface-2"
        >
          <ShieldQuestion className="size-5" />
          <span className="flex-1">
            <span className="block font-semibold">Test your protection</span>
            <span className="block text-sm text-muted-foreground">
              Attack your own account with your 12 words and watch the chain refuse.
            </span>
          </span>
        </button>
      )}
      <div className="divide-y rounded-3xl bg-surface">
        <div className="flex items-center gap-3 p-4">
          {wallet.lock.kind === 'passkey' ? (
            <Fingerprint className="size-5" />
          ) : (
            <Laptop className="size-5" />
          )}
          <span className="flex-1">
            <span className="block font-semibold">Second key</span>
            <span className="block text-sm text-muted-foreground">
              {wallet.lock.kind === 'passkey'
                ? 'On this device, locked with Face ID or fingerprint'
                : 'Locked to this browser'}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => sheets.open('backup')}
          className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
        >
          <KeyRound className="size-5" />
          <span className="flex-1">
            <span className="block font-semibold">Backup</span>
            <span className="block text-sm text-muted-foreground">
              {wallet.backupSavedAt
                ? `Saved ${formatWhen(wallet.backupSavedAt)}`
                : 'Not saved yet: your 12 words and backup code'}
            </span>
          </span>
          <span className="text-sm font-semibold text-link">{wallet.backupSavedAt ? 'Show' : 'Save'}</span>
        </button>
      </div>
    </div>
  )
}
