'use client'

import { Check, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton, SecondaryButton } from '@/features/start/ui'
import type { NetworkId } from '@/lib/chain/network'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

const ROWS: { id: NetworkId; name: string; sub: string }[] = [
  { id: 'testnet', name: 'QoreChain Testnet', sub: 'Free test QOR. Everything works here.' },
  { id: 'mainnet', name: 'QoreChain Mainnet', sub: 'Real QOR: send, receive and stake.' },
]

/**
 * Testnet or mainnet. Mainnet needs the backup saved first: tapping it without one opens that step directly (and
 * comes back here when the backup is saved), then says once that it's real money.
 */
export function NetworkSheet({ onClose }: { onClose: () => void }) {
  const { network, setNetwork, wallet } = useWallet()
  const sheets = useSheets()
  const backedUp = Boolean(wallet?.backupSavedAt)
  // A wallet locked to this browser opens with no prompt: fine for test coins, said plainly before real ones.
  const opensSilently = wallet?.lock.kind === 'browser' && !wallet.phone
  const [step, setStep] = useState<'list' | 'backup-first' | 'confirm'>(
    sheets.params.go === 'mainnet' && backedUp && network !== 'mainnet' ? 'confirm' : 'list',
  )

  if (step === 'backup-first') {
    return (
      <>
        <SheetHeader title="Mainnet" onBack={() => setStep('list')} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <span className="grid size-14 place-items-center rounded-full bg-warning-muted text-warning">
            <KeyRound className="size-6" />
          </span>
          <h3 className="mt-5 text-[24px] leading-tight font-semibold tracking-tight">
            Save your backup first
          </h3>
          <p className="mt-2 text-[17px] text-muted-foreground">
            Mainnet holds real QOR. Your 12 words and your backup code are the only way back if this device is
            lost. It takes a minute.
          </p>
          <div className="mt-auto space-y-2 pt-8">
            <PrimaryButton onClick={() => sheets.open('backup', { next: 'mainnet' })}>
              Save my backup
            </PrimaryButton>
            <SecondaryButton onClick={() => setStep('list')}>Stay on testnet</SecondaryButton>
          </div>
        </div>
      </>
    )
  }

  if (step === 'confirm') {
    return (
      <>
        <SheetHeader title="Switch to mainnet" onBack={() => setStep('list')} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <p className="text-[17px]">
            Mainnet uses real QOR. Send, receive and stake work there; the vault, the daily allowance and
            swaps stay on testnet for now.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Your account needs a little real QOR before it can be protected on mainnet.
          </p>
          {opensSilently && (
            <div className="mt-5">
              <Notice tone="warning">
                This wallet is locked to this browser, not to your face or fingerprint, so it approves without
                asking. Anyone who can use this browser can send your real QOR.{' '}
                <button
                  type="button"
                  onClick={() => sheets.open('phone')}
                  className="font-semibold underline"
                >
                  Keep the second key on your phone instead
                </button>
              </Notice>
            </div>
          )}
          <div className="mt-auto pt-8">
            <PrimaryButton
              onClick={async () => {
                await setNetwork('mainnet')
                onClose()
              }}
            >
              {opensSilently ? 'I understand: use mainnet' : 'Use mainnet'}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <SheetHeader title="Network" onClose={onClose} />
      <div className="space-y-1 px-3 pb-8">
        {ROWS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={async () => {
              if (r.id === network) return onClose()
              if (r.id === 'mainnet') return setStep(backedUp ? 'confirm' : 'backup-first')
              await setNetwork(r.id)
              onClose()
            }}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left ${r.id === network ? 'bg-surface' : 'hover:bg-hover'}`}
          >
            {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
            <img src="/tokens/qor.png" alt="" width={36} height={36} className="size-9 rounded-full" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{r.name}</span>
              <span className="block text-[13px] text-muted-foreground">{r.sub}</span>
            </span>
            {r.id === network ? (
              <Check className="size-4" />
            ) : (
              r.id === 'mainnet' &&
              !backedUp && (
                <span className="shrink-0 rounded-full bg-warning-muted px-2.5 py-1 text-xs font-semibold text-warning">
                  Backup first
                </span>
              )
            )}
          </button>
        ))}
      </div>
    </>
  )
}
