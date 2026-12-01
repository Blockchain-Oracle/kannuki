/**
 * QoreChain networks and every chain constant the wallet uses. Sources: docs.qorechain.io/appendix/networks, the
 * event FAQ (second testnet node, browser CORS since 28 Nov 2026) and live probes recorded in
 * context/01-qorechain-chain/network.md. No other file hard-codes an endpoint, chain id, denom or fee.
 */

export type NetworkId = 'testnet' | 'mainnet'

export interface Network {
  id: NetworkId
  /** Cosmos chain id, used in sign bytes and proofs of possession. */
  chainId: string
  /** EVM chain id (eth_chainId). */
  evmChainId: number
  /** Cosmos REST (LCD) endpoints, primary first. CORS is open on all of them. */
  rest: readonly string[]
  /** CometBFT RPC endpoints, primary first (broadcast goes here). */
  rpc: readonly string[]
  /** EVM JSON-RPC endpoints, primary first. */
  evm: readonly string[]
  /** Block explorer; tx links need `?network=` to open on the right network. */
  explorerTx: (hash: string) => string
  explorerAddress: (address: string) => string
  /** Features that exist only here (precompiles, abstract accounts, AMM pools, IBC). */
  testnetOnlyFeatures: boolean
}

const EXPLORER = 'https://explore.qore.network'

export const NETWORKS: Record<NetworkId, Network> = {
  testnet: {
    id: 'testnet',
    chainId: 'qorechain-diana',
    evmChainId: 9800,
    rest: ['https://api-testnet.qore.host', 'https://api-testnet-2.qore.host'],
    rpc: ['https://rpc-testnet.qore.host', 'https://rpc-testnet-2.qore.host'],
    evm: ['https://evm-testnet.qore.host', 'https://evm-testnet-2.qore.host'],
    explorerTx: (hash) => `${EXPLORER}/tx/${hash}?network=testnet`,
    explorerAddress: (address) => `${EXPLORER}/address/${address}?network=testnet`,
    testnetOnlyFeatures: true,
  },
  mainnet: {
    id: 'mainnet',
    chainId: 'qorechain-vladi',
    evmChainId: 9801,
    rest: ['https://api.qore.host'],
    rpc: ['https://rpc.qore.host'],
    evm: ['https://evm.qore.host'],
    explorerTx: (hash) => `${EXPLORER}/tx/${hash}?network=mainnet`,
    explorerAddress: (address) => `${EXPLORER}/address/${address}?network=mainnet`,
    testnetOnlyFeatures: false,
  },
}

export const DEFAULT_NETWORK: NetworkId = 'testnet'

/** The native coin. 1 QOR = 10^6 uqor on the Cosmos side; 1 uqor = 10^12 wei on the EVM side. */
export const QOR = { denom: 'uqor', symbol: 'QOR', decimals: 6, evmDecimals: 18 } as const

/** Fest test tokens (testnet). Each exists as a bank coin `erc20:<address>` and as an ERC-20 balance. */
export const FEST_TOKENS = [
  { symbol: 'fUSD', name: 'Fest USD', address: '0x97143B771D34ddb9130b807b135Ae675A5a963CA', decimals: 6 },
  { symbol: 'fETH', name: 'Fest ETH', address: '0x02292293c13880a26242690eb70a0e42B8E91c28', decimals: 18 },
  { symbol: 'fBTC', name: 'Fest BTC', address: '0x4604e7E45b2ecdbfbDc157103f5B2b62cb16451A', decimals: 8 },
] as const

/** EVM precompiles (testnet only; inactive on mainnet). */
export const PRECOMPILES = {
  pqcVerify: '0x0000000000000000000000000000000000000a01',
  pqcKeyStatus: '0x0000000000000000000000000000000000000a02',
} as const

/** Staking: unbonding takes 21 days on QoreChain. */
export const UNBONDING_DAYS = 21

/** The one-transaction EVM window used only to create a vault: 60 blocks (about 90 s at ~1.47 s blocks). */
export const VAULT_WINDOW = { blocks: 60, maxTxs: 1 } as const

/**
 * Fixed fees per message type: gas limit = observed gas_used × 1.3 (rounded up), fee = limit × 0.1 uqor (the floor;
 * the whole limit is charged). Observed values: context/10-build/research/qorechain-integration.md "Fees seen".
 * No simulate before signing: REST simulate checks the ML-DSA signature, so it would mean signing twice.
 */
export const GAS = {
  registerKey: 400_000,
  /** MsgRotatePQCKey carries two ML-DSA-87 signatures; not measured yet, so above registerKey. */
  rotateKey: 480_000,
  bankSend: 260_000,
  openWindow: 250_000,
  closeWindow: 225_000,
  ammSwap: 365_000,
  crossVmCall: 400_000,
  convertErc20: 640_000,
  delegate: 330_000,
  undelegate: 400_000,
  redelegate: 450_000,
  /** Not observed on testnet yet; S11 measures it and replaces this conservative limit. */
  claimRewards: 300_000,
  /** x/stakingtier, not measured yet: sized like a delegate. */
  lockDelegation: 330_000,
  claimBonus: 250_000,
  linkAuthenticator: 305_000,
  /** Not measured; a single small message, sized like a link. */
  revokeAuthenticator: 260_000,
  executeCosmos: 290_000,
  ibcTransfer: 275_000,
} as const

export const MIN_GAS_PRICE_UQOR = 0.1

export function feeFor(gasLimit: number): { amount: { denom: string; amount: string }[]; gas: string } {
  return {
    amount: [{ denom: QOR.denom, amount: String(Math.ceil(gasLimit * MIN_GAS_PRICE_UQOR)) }],
    gas: String(gasLimit),
  }
}

/** Kannuki's savings-vault factory (testnet), deployed with `forge create` (context: probes). */
export const VAULT_FACTORY = '0x4aa36338cfd4467377bAF3ABC887d08F61c56a91' as const
