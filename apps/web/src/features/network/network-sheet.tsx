'use client'

import { Check } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import type { NetworkId } from '@/lib/chain/network'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

const ROWS: { id: NetworkId; name: string; sub: string }[] = [
  { id: 'testnet', name: 'QoreChain Testnet', sub: 'Free test QOR. Everything works here.' },
  { id: 'mainnet', name: 'QoreChain Mainnet', sub: 'Real QOR: send, receive and stake.' },
]

/** Testnet or mainnet. Mainnet needs the backup saved first, and says once that it's real money. */
export function NetworkSheet({ onClose }: { onClose: () => void }) {
  const { network, setNetwork, wallet } = useWallet()
  const sheets = useSheets()
  const [confirming, setConfirming] = useState(false)
  const backedUp = Boolean(wallet?.backupSavedAt)

  if (confirming) {
    return (
      <>
        <SheetHeader title="Switch to mainnet" onBack={() => setConfirming(false)} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <p className="text-[17px]">
            Mainnet uses real QOR. Send, receive and stake work there; the vault, the daily allowance and
            swaps stay on testnet for now.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Your account needs a little real QOR before it can be protected on mainnet.
          </p>
          <div className="mt-auto pt-8">
            <PrimaryButton
              onClick={async () => {
                await setNetwork('mainnet')
                onClose()
              }}
            >
              Use mainnet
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
              if (r.id === 'mainnet') {
                if (backedUp) setConfirming(true)
                return
              }
              await setNetwork(r.id)
              onClose()
            }}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3.5 text-left ${r.id === network ? 'bg-surface' : 'hover:bg-hover'}`}
          >
            {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
            <img src="/tokens/qor.png" alt="" width={36} height={36} className="size-9 rounded-full" />
            <span className="flex-1">
              <span className="block font-semibold">{r.name}</span>
              <span className="block text-[13px] text-muted-foreground">{r.sub}</span>
            </span>
            {r.id === network && <Check className="size-4" />}
          </button>
        ))}
        {!backedUp && (
          <div className="px-3 pt-3">
            <Notice tone="warning">
              Save your backup before using mainnet.{' '}
              <button type="button" className="underline" onClick={() => sheets.open('backup')}>
                Save it now
              </button>
            </Notice>
          </div>
        )}
      </div>
    </>
  )
}
