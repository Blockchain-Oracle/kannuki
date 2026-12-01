import type { NetworkId } from '@/lib/chain/network'

/** Which QoreChain network the wallet is on. Mainnet is tinted: real QOR. */
export function NetworkChip({ network, onClick }: { network: NetworkId; onClick?: () => void }) {
  const mainnet = network === 'mainnet'
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition-colors ${mainnet ? 'bg-warning-muted text-warning' : 'bg-surface text-muted-foreground hover:text-foreground'}`}
    >
      <span className={`size-1.5 rounded-full ${mainnet ? 'bg-warning' : 'bg-success'}`} />
      {mainnet ? 'Mainnet' : 'Testnet'}
    </button>
  )
}
