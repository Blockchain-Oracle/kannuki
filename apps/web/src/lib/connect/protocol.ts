/**
 * How a website talks to Kannuki's extension: the shapes both sides share, the exact text a "sign message" request
 * signs, and how anyone can check the two signatures that come back.
 *
 * A site never gets a key. It gets an address after the person connects, and signatures or a transaction hash only
 * after the person approves each request in the extension's own window (with Face ID).
 */
export const CONNECT_VERSION = '1'

export type ConnectMethod =
  | 'kannuki_connect'
  | 'kannuki_accounts'
  | 'kannuki_disconnect'
  | 'kannuki_signMessage'
  | 'kannuki_send'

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

/** Standard provider error codes (EIP-1193's numbers, so sites can reuse their handling). */
export const ERR = {
  rejected: { code: 4001, message: 'The request was declined in Kannuki.' },
  unauthorized: { code: 4100, message: 'This site is not connected to Kannuki. Call kannuki_connect first.' },
  unsupported: { code: 4200, message: 'Kannuki does not support this request.' },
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
}
