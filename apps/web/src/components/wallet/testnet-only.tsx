'use client'

import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { PrimaryButton } from '@/features/start/ui'
import { useWallet } from '@/lib/wallet/wallet-context'

/** A testnet-only feature opened on mainnet: say which, why, and switch back in one tap (never a dead end). */
export function TestnetOnly({
  title,
  feature,
  onClose,
}: {
  title: string
  feature: string
  onClose: () => void
}) {
  const { setNetwork } = useWallet()
  const [busy, setBusy] = useState(false)
  return (
    <>
      <SheetHeader title={title} onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <FlaskConical className="size-10 text-muted-foreground" />
        <p className="mt-4 text-[17px]">
          {feature} works on testnet only for now: QoreChain hasn’t switched it on for mainnet.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Same account, same keys: switching only changes which chain you see.
        </p>
        <div className="mt-auto pt-8">
          <PrimaryButton
            busy={busy}
            onClick={async () => {
              setBusy(true)
              await setNetwork('testnet')
              setBusy(false)
            }}
          >
            Switch to testnet
          </PrimaryButton>
        </div>
      </div>
    </>
  )
}
