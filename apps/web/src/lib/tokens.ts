/**
 * Identity for every asset the wallet can show: name, symbol and real logo. QOR's logo and the IBC chains' logos come
 * from the Cosmos chain registry (public/tokens, self-hosted); the fest tokens have no logo anywhere, so Kannuki draws
 * plain marks for them.
 */
import { FEST_TOKENS } from './chain/network'

export interface TokenIdentity {
  symbol: string
  name: string
  logo: string | null
  /** No market price exists for it (test tokens). */
  testToken?: boolean
}

const FEST_LOGOS: Record<string, string> = {
  fUSD: '/tokens/fusd.svg',
  fETH: '/tokens/feth.svg',
  fBTC: '/tokens/fbtc.svg',
}

/** IBC tokens by their base denom on the counterparty chain (testnet channels 0–9). */
const IBC_BY_BASE: Record<string, TokenIdentity> = {
  uatom: { symbol: 'ATOM', name: 'Cosmos Hub', logo: '/tokens/atom.png', testToken: true },
  uosmo: { symbol: 'OSMO', name: 'Osmosis', logo: '/tokens/osmo.png', testToken: true },
  inj: { symbol: 'INJ', name: 'Injective', logo: '/tokens/inj.png', testToken: true },
  uakt: { symbol: 'AKT', name: 'Akash', logo: '/tokens/akt.png', testToken: true },
  utia: { symbol: 'TIA', name: 'Celestia', logo: '/tokens/tia.png', testToken: true },
  utestcore: { symbol: 'CORE', name: 'Coreum', logo: '/tokens/core.png', testToken: true },
  adv4tnt: { symbol: 'DYDX', name: 'dYdX', logo: '/tokens/dydx.png', testToken: true },
  atestfet: { symbol: 'FET', name: 'Fetch.ai', logo: '/tokens/fet.png', testToken: true },
  uallo: { symbol: 'ALLO', name: 'Allora', logo: '/tokens/allo.png', testToken: true },
  uixo: { symbol: 'IXO', name: 'ixo', logo: '/tokens/ixo.png', testToken: true },
}

export const QOR_IDENTITY: TokenIdentity = { symbol: 'QOR', name: 'QoreChain', logo: '/tokens/qor.png' }

export function tokenIdentity(denom: string, fallbackSymbol?: string, ibcBase?: string): TokenIdentity {
  if (denom === 'uqor') return QOR_IDENTITY
  const fest = FEST_TOKENS.find((t) => `erc20:${t.address}`.toLowerCase() === denom.toLowerCase())
  if (fest)
    return { symbol: fest.symbol, name: fest.name, logo: FEST_LOGOS[fest.symbol] ?? null, testToken: true }
  if (ibcBase && IBC_BY_BASE[ibcBase]) return IBC_BY_BASE[ibcBase]
  const sym = fallbackSymbol ?? denom.split('/').pop() ?? denom
  return { symbol: sym.toUpperCase().slice(0, 8), name: sym, logo: null, testToken: true }
}

/** The Developer Fest's test tokens (fUSD, fETH, fBTC), on either side. */
export function isTestToken(denom: string): boolean {
  return FEST_TOKENS.some((t) => `erc20:${t.address}`.toLowerCase() === denom.toLowerCase())
}
