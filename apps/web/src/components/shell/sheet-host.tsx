'use client'

import { AccountsSheet } from '@/features/accounts/accounts-sheet'
import { AssetSheet } from '@/features/asset/asset-sheet'
import { CommandSheet } from '@/features/command/command-sheet'
import { VaultSheet } from '@/features/earn/vault-sheet'
import { AddFundsSheet } from '@/features/home/add-funds-sheet'
import { QorexSheet } from '@/features/home/qorex-sheet'
import { ContactsSheet, HowSheet, InstallSheet, SupportSheet } from '@/features/menu/info-sheets'
import { MenuSheet } from '@/features/menu/menu-sheet'
import { SettingsSheet } from '@/features/menu/settings-sheet'
import { NetworkSheet } from '@/features/network/network-sheet'
import { ReceiveSheet } from '@/features/receive/receive-sheet'
import { BackupSheet } from '@/features/security/backup-sheet'
import { ProtectSheet } from '@/features/security/protect-sheet'
import { SelfTestSheet } from '@/features/security/self-test-sheet'
import { SendSheet } from '@/features/send/send-sheet'
import { useSheets } from '@/lib/wallet/sheets'
import { ResponsiveSheet } from './responsive-sheet'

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
}

/** Renders whichever sheet is open (one at a time). */
export function SheetHost() {
  const { name, params, close } = useSheets()
  return (
    <ResponsiveSheet
      open={name !== null}
      onOpenChange={(o) => !o && close()}
      title={name ? TITLES[name] : 'Sheet'}
    >
      {name === 'receive' && <ReceiveSheet onClose={close} />}
      {name === 'add-funds' && <AddFundsSheet onClose={close} />}
      {name === 'accounts' && <AccountsSheet onClose={close} />}
      {name === 'network' && <NetworkSheet onClose={close} />}
      {name === 'asset' && <AssetSheet denom={params.denom ?? 'uqor'} onClose={close} />}
      {name === 'backup' && <BackupSheet onClose={close} />}
      {name === 'protect' && <ProtectSheet onClose={close} />}
      {name === 'qorex' && <QorexSheet onClose={close} />}
      {name === 'self-test' && <SelfTestSheet onClose={close} />}
      {name === 'send' && (
        <SendSheet denom={params.denom} to={params.to} amount={params.amount} onClose={close} />
      )}
      {name === 'vault' && <VaultSheet onClose={close} />}
      {name === 'menu' && <MenuSheet onClose={close} />}
      {name === 'settings' && <SettingsSheet onClose={close} />}
      {name === 'how' && <HowSheet onClose={close} />}
      {name === 'support' && <SupportSheet onClose={close} />}
      {name === 'install' && <InstallSheet onClose={close} />}
      {name === 'contacts' && <ContactsSheet onClose={close} />}
      {name === 'command' && <CommandSheet onClose={close} />}
    </ResponsiveSheet>
  )
}
