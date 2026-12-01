import type { NetworkId } from '@/lib/chain/network'
import { NetworkLogo } from './network-logo'

/** Which QoreChain network the wallet is on. Mainnet is tinted: real QOR. */
export function NetworkChip({ network, onClick }: { network: NetworkId; onClick?: () => void }) {
  const mainnet = network === 'mainnet'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 items-center gap-1.5 rounded-full pr-3 pl-1 text-xs font-semibold transition-colors ${mainnet ? 'bg-warning-muted text-warning' : 'bg-surface text-muted-foreground hover:text-foreground'}`}
    >
      <NetworkLogo size={22} />
      {mainnet ? 'Mainnet' : 'Testnet'}
    </button>
  )
}
