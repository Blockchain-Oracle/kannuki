/**
 * How a website talks to Kannuki's extension: the shapes both sides share, the exact text a "sign message" request
 * signs, and how anyone can check the two signatures that come back.
 *
 * A site never gets a key. It gets an address after the person connects, and signatures or a transaction hash only
 * after the person approves each request in the extension's own window (with Face ID).
 */
export const CONNECT_VERSION = '2'

export type ConnectMethod =
  | 'kannuki_connect'
  | 'kannuki_accounts'
  | 'kannuki_disconnect'
  | 'kannuki_signMessage'
  | 'kannuki_send'
  | 'kannuki_signAndBroadcast'
  | 'kannuki_switchNetwork'

export const KANNUKI_METHODS: readonly ConnectMethod[] = [
  'kannuki_connect',
  'kannuki_accounts',
  'kannuki_disconnect',
  'kannuki_signMessage',
  'kannuki_send',
  'kannuki_signAndBroadcast',
  'kannuki_switchNetwork',
]

/**
 * The Ethereum provider's methods (EIP-1193), for apps written for EVM wallets. Kannuki answers them for QoreChain
 * only. A contract call goes out on QoreChain's native lane, signed by both keys: no EVM window is ever opened.
 */
export const EVM_ASK = [
  'eth_requestAccounts',
  'wallet_switchEthereumChain',
  'wallet_addEthereumChain',
  'personal_sign',
  'eth_sendTransaction',
] as const
export const EVM_ANSWER = ['eth_accounts', 'eth_chainId', 'net_version', 'wallet_getPermissions'] as const
/** Read-only calls passed straight to QoreChain's public EVM endpoint. */
export const EVM_READS = [
  'eth_blockNumber',
  'eth_call',
  'eth_estimateGas',
  'eth_gasPrice',
  'eth_maxPriorityFeePerGas',
  'eth_feeHistory',
  'eth_getBalance',
  'eth_getCode',
  'eth_getStorageAt',
  'eth_getTransactionCount',
  'eth_getBlockByNumber',
  'eth_getBlockByHash',
  'eth_getLogs',
  'eth_getTransactionByHash',
  'eth_getTransactionReceipt',
  'web3_clientVersion',
] as const

/** Every method a pending approval can carry. */
export type AskMethod = ConnectMethod | (typeof EVM_ASK)[number]

/** QoreChain's two networks as an EVM app names them. */
export const EVM_CHAINS = { '0x2648': 'testnet', '0x2649': 'mainnet' } as const
export const evmChainHex = (network: 'testnet' | 'mainnet') => (network === 'mainnet' ? '0x2649' : '0x2648')

/** What a connected site knows about the account: public data only. */
export interface ConnectedAccount {
  name: string
  qor1: string
  evm: string
  /** Key two's public key (ML-DSA-87, hex): the one registered on QoreChain for this account. */
  pqcPublicKey: string
  network: 'testnet' | 'mainnet'
}

export interface SignedMessage {
  /** The exact text that was signed (the site's message under Kannuki's heading and the site's own address). */
  signed: string
  /** Key one's signature over sha256(signed): compact secp256k1, hex. */
  signature: string
  /** Key two's signature over the same bytes: ML-DSA-87, hex. */
  pqcSignature: string
  publicKey: string
  pqcPublicKey: string
}

export interface SendRequest {
  /** qor1… address. */
  to: string
  /** Amount in QOR, as a decimal string ("0.5"). */
  amount: string
  memo?: string
}

export type SendResult =
  | { status: 'included'; hash: string }
  | { status: 'unknown'; hash: string }
  | { status: 'refused'; reason: string }

/** One message of a transaction, protobuf-encoded: the same shape QoreChain's own wallet takes. */
export interface EncodedMessage {
  typeUrl: string
  /** The message's bytes: a Uint8Array, an array of numbers, base64, or 0x-hex. */
  value: Uint8Array | number[] | string
}

export interface TransactionRequest {
  messages: EncodedMessage[]
  memo?: string
  /** Optional. Kannuki uses its own fixed table and never goes below it. */
  gasLimit?: number | string
}

export type TransactionResult =
  | { status: 'included'; hash: string; height: number; gasUsed: number }
  | { status: 'unknown'; hash: string }
  | { status: 'failed'; hash: string; reason: string }
  | { status: 'refused'; reason: string }

/** Standard provider error codes (EIP-1193's numbers, so sites can reuse their handling). */
export const ERR = {
  rejected: { code: 4001, message: 'The request was declined in Kannuki.' },
  unauthorized: { code: 4100, message: 'This site is not connected to Kannuki. Call kannuki_connect first.' },
  unsupported: { code: 4200, message: 'Kannuki does not support this request.' },
  unknownChain: { code: 4902, message: 'Kannuki only works on QoreChain (testnet 0x2648, mainnet 0x2649).' },
  badParams: { code: -32602, message: 'Kannuki could not read this request.' },
  noWallet: { code: 4900, message: 'Kannuki has no wallet yet. Open the extension to make one.' },
} as const

/**
 * The text that gets signed. The heading and the site's address are part of it, so a signature made for one site
 * can't be replayed on another, and it can never be mistaken for a transaction.
 */
export const messageToSign = (origin: string, message: string): string =>
  `Kannuki signed message\nSite: ${origin}\n\n${message}`

/** What a page sees as `window.kannuki`. */
export interface KannukiProvider {
  readonly isKannuki: true
  readonly version: string
  request(args: { method: 'kannuki_connect' }): Promise<ConnectedAccount>
  request(args: { method: 'kannuki_accounts' }): Promise<ConnectedAccount | null>
  request(args: { method: 'kannuki_disconnect' }): Promise<true>
  request(args: { method: 'kannuki_signMessage'; params: { message: string } }): Promise<SignedMessage>
  request(args: { method: 'kannuki_send'; params: SendRequest }): Promise<SendResult>
  request(args: {
    method: 'kannuki_signAndBroadcast'
    params: TransactionRequest
  }): Promise<TransactionResult>
  request(args: {
    method: 'kannuki_switchNetwork'
    params: { network: 'testnet' | 'mainnet' }
  }): Promise<{ network: 'testnet' | 'mainnet' }>
  /** The same transaction call in the shape QoreChain's own wallet uses, for code written against it. */
  readonly native: {
    readonly capabilities: readonly string[]
    enable(chainId: string): Promise<void>
    getKey(
      chainId: string,
    ): Promise<{ name: string; bech32Address: string; evmAddress: string; pqcPublicKey: string }>
    signAndBroadcast(req: TransactionRequest & { chainId: string }): Promise<{
      txHash: string
      code: number
      height?: number
    }>
  }
  /** The EIP-1193 provider (also announced through EIP-6963 as "Kannuki", rdns xyz.kannuki). */
  readonly ethereum: {
    request(args: { method: string; params?: unknown }): Promise<unknown>
    on(event: string, fn: (...a: unknown[]) => void): void
    removeListener(event: string, fn: (...a: unknown[]) => void): void
  }
}
