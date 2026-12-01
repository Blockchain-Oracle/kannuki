import { WalletShell } from '@/components/shell/wallet-shell'

export default function Layout({ children }: LayoutProps<'/app'>) {
  return <WalletShell>{children}</WalletShell>
}
