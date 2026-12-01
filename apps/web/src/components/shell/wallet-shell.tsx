'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'
import { useProtection } from '@/lib/queries'
import { SheetProvider, useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'
import { AppHeader } from './app-header'
import { BottomTabs } from './bottom-tabs'
import { SheetHost } from './sheet-host'

function Frame({ children }: { children: ReactNode }) {
  const { account, network, net, wallet } = useWallet()
  const sheets = useSheets()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  if (!account) return null
  return (
    <div
      className={`mx-auto flex min-h-dvh w-full max-w-[480px] flex-col transition-[margin] duration-200 lg:border-x ${sheets.name ? 'lg:mr-[460px] xl:mr-auto' : ''}`}
    >
      <AppHeader
        accountName={account.name}
        qor1={account.qor1}
        evm={account.evm}
        protectedNow={protection.data === 'protected'}
        network={network}
        onAccounts={() => sheets.open('accounts')}
        onNetwork={() => sheets.open('network')}
        onMenu={() => sheets.open('menu')}
        menuBadge={wallet && !wallet.backupSavedAt ? 1 : undefined}
      />
      <main className="flex-1">{children}</main>
      <BottomTabs />
      <SheetHost />
    </div>
  )
}

/** The wallet's frame: header, the place, bottom tabs and the sheet host. No wallet in this browser → Start. */
export function WalletShell({ children }: { children: ReactNode }) {
  const { status } = useWallet()
  const router = useRouter()
  useEffect(() => {
    if (status === 'none') router.replace('/start')
  }, [status, router])
  if (status !== 'ready') {
    return (
      <div className="mx-auto w-full max-w-[480px] space-y-4 p-4" aria-busy="true">
        <div className="h-14 animate-pulse rounded-2xl bg-surface" />
        <div className="h-16 w-48 animate-pulse rounded-xl bg-surface" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      </div>
    )
  }
  return (
    <SheetProvider>
      <Frame>{children}</Frame>
    </SheetProvider>
  )
}
