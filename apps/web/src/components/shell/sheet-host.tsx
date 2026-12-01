'use client'

import { AccountsSheet } from '@/features/accounts/accounts-sheet'
import { AssetSheet } from '@/features/asset/asset-sheet'
import { CommandSheet } from '@/features/command/command-sheet'
import { StakeSheet } from '@/features/earn/stake-sheet'
import { VaultSheet } from '@/features/earn/vault-sheet'
import { AddFundsSheet } from '@/features/home/add-funds-sheet'
import { QorexSheet } from '@/features/home/qorex-sheet'
import { ContactsSheet, HowSheet, InstallSheet, SupportSheet } from '@/features/menu/info-sheets'
import { MenuSheet } from '@/features/menu/menu-sheet'
import { SettingsSheet } from '@/features/menu/settings-sheet'
import { NetworkSheet } from '@/features/network/network-sheet'
import { NotificationsSheet } from '@/features/notifications/notices'
import { ReceiveSheet } from '@/features/receive/receive-sheet'
import { ScanSheet } from '@/features/scan/scan-sheet'
import { AllowanceSheet } from '@/features/security/allowance-sheet'
import { BackupSheet } from '@/features/security/backup-sheet'
import { LockSheet } from '@/features/security/lock-sheet'
import { PhoneSheet } from '@/features/security/phone-sheet'
import { ProtectSheet } from '@/features/security/protect-sheet'
import { RevealSheet } from '@/features/security/reveal-sheet'
import { SelfTestSheet } from '@/features/security/self-test-sheet'
import { SendSheet } from '@/features/send/send-sheet'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { MODAL_SHEETS, type SheetName, useSheets } from '@/lib/wallet/sheets'
import { ResponsiveSheet } from './responsive-sheet'
import { PageContext } from './sheet-header'

const TITLES: Record<string, string> = {
  receive: 'Receive',
  'add-funds': 'Add funds',
  accounts: 'Accounts',
  network: 'Network',
  asset: 'Asset',
  backup: 'Save your backup',
  protect: 'Protect this account',
  qorex: 'Bring funds from QoreX',
  'self-test': 'Test your protection',
  send: 'Send',
  vault: 'Savings vault',
  menu: 'Menu',
  settings: 'Settings',
  how: 'How it works',
  support: 'Support',
  install: 'Install',
  contacts: 'Contacts',
  command: 'Ask Kannuki',
  lock: 'Change lock',
  reveal: 'Your 12 words',
  allowance: 'Daily allowance',
  swap: 'Swap',
  scan: 'Scan to pay',
  stake: 'Stake',
  phone: 'Phone approval',
  notifications: 'Notifications',
}

function Content({
  name,
  params,
  close,
}: {
  name: SheetName
  params: Record<string, string>
  close: () => void
}) {
  switch (name) {
    case 'receive':
      return <ReceiveSheet onClose={close} />
    case 'add-funds':
      return <AddFundsSheet onClose={close} />
    case 'accounts':
      return <AccountsSheet onClose={close} />
    case 'network':
      return <NetworkSheet onClose={close} />
    case 'asset':
      return <AssetSheet denom={params.denom ?? 'uqor'} onClose={close} />
    case 'backup':
      return <BackupSheet onClose={close} />
    case 'protect':
      return <ProtectSheet onClose={close} />
    case 'qorex':
      return <QorexSheet onClose={close} />
    case 'self-test':
      return <SelfTestSheet onClose={close} />
    case 'send':
      return <SendSheet denom={params.denom} to={params.to} amount={params.amount} onClose={close} />
    case 'vault':
      return <VaultSheet onClose={close} />
    case 'menu':
      return <MenuSheet onClose={close} />
    case 'settings':
      return <SettingsSheet onClose={close} />
    case 'how':
      return <HowSheet onClose={close} />
    case 'support':
      return <SupportSheet onClose={close} />
    case 'install':
      return <InstallSheet onClose={close} />
    case 'contacts':
      return <ContactsSheet onClose={close} />
    case 'command':
      return <CommandSheet onClose={close} />
    case 'lock':
      return <LockSheet onClose={close} />
    case 'reveal':
      return <RevealSheet onClose={close} />
    case 'allowance':
      return <AllowanceSheet onClose={close} />
    case 'swap':
      return <SwapSheet from={params.from} to={params.to} amount={params.amount} onClose={close} />
    case 'scan':
      return <ScanSheet onClose={close} />
    case 'notifications':
      return <NotificationsSheet onClose={close} />
    case 'phone':
      return <PhoneSheet onClose={close} />
    case 'stake':
      return (
        <StakeSheet
          mode={params.mode as 'stake' | 'unstake' | 'move' | 'manage' | undefined}
          validator={params.validator}
          onClose={close}
        />
      )
  }
}

/** The open flow as a page in the wallet's column (the reference pushes a page with its own header). */
export function SheetPage() {
  const { name, params, close } = useSheets()
  if (!name || MODAL_SHEETS.has(name)) return null
  return (
    <section aria-label={TITLES[name]} className="flex flex-1 flex-col">
      <PageContext.Provider value={true}>
        <Content key={name} name={name} params={params} close={close} />
      </PageContext.Provider>
    </section>
  )
}

/** Quick choices (network, add funds, the menu) as a small modal over the page. */
export function SheetModal() {
  const { name, params, close } = useSheets()
  const modal = name !== null && MODAL_SHEETS.has(name)
  return (
    <ResponsiveSheet open={modal} onOpenChange={(o) => !o && close()} title={name ? TITLES[name] : 'Sheet'}>
      {modal && name && <Content name={name} params={params} close={close} />}
    </ResponsiveSheet>
  )
}
