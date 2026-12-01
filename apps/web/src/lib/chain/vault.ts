/**
 * The savings vault (contracts/src/SavingsVault.sol, VaultFactory.sol) from the wallet:
 *  - start saving = one approval: a one-transaction EVM window scoped to the factory, then `createVault{value}`
 *    (probe 1); a thief racing the window could only put the money into the owner's own new vault;
 *  - deposit = a plain both-keys bank send to the vault's qor1 address (probe 2);
 *  - withdraw / cancel / release = the owner's cross-VM call, carrying an ML-DSA-87 signature the vault checks with
 *    `pqcVerify` against the key `pqcKeyStatus` reports (probe 3).
 */
import { pqcSign, type UnifiedAccount } from '@qorechain/sdk'
import {
  createWalletClient,
  decodeFunctionResult,
  defineChain,
  encodeFunctionData,
  hexToBytes,
  http,
  parseAbi,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { evmToQor1 } from '../recipients'
import { bankSend, evmCall, openScopedWindow } from './msgs'
import { GAS, type Network, VAULT_FACTORY, VAULT_WINDOW } from './network'
import { evmRpc } from './rest'
import { signAndSend, type TxOutcome } from './tx'

export const VAULT_ABI = parseAbi([
  'function message(uint8 action, uint256 a, uint256 b, uint256 nonce, uint256 deadline) view returns (bytes)',
  'function withdraw(address to, uint256 amount, uint256 deadline, bytes signature) returns (bool paidNow, uint256 pendingId)',
  'function cancel(uint256 id, uint256 deadline, bytes signature)',
  'function release(uint256 id)',
  'function nonce() view returns (uint256)',
  'function dailyLimit() view returns (uint256)',
  'function instantLeftToday() view returns (uint256)',
  'function nextPendingId() view returns (uint256)',
  'function pending(uint256 id) view returns (address to, bool open, uint256 releaseAt, uint256 amount)',
  'function available() view returns (uint256)',
])
const FACTORY_ABI = parseAbi(['function createVault(uint256 dailyLimit) payable returns (address)'])

/** 1 uqor in wei: QOR has 6 decimals on the native side, 18 on the EVM side. */
export const WEI_PER_UQOR = 1_000_000_000_000n

async function read<T>(net: Network, address: string, fn: string, args: readonly unknown[] = []): Promise<T> {
  // biome-ignore lint/suspicious/noExplicitAny: viem's generic ABI typing is too narrow for this table-driven call
  const data = encodeFunctionData({ abi: VAULT_ABI, functionName: fn as any, args: args as any })
  const out = await evmRpc<`0x${string}`>(net, 'eth_call', [{ to: address, data }, 'latest'])
  // biome-ignore lint/suspicious/noExplicitAny: see above
  return decodeFunctionResult({ abi: VAULT_ABI, functionName: fn as any, data: out }) as T
}

export interface PendingWithdrawal {
  id: bigint
  to: string
  amountWei: bigint
  releaseAt: number
}

export interface VaultState {
  address: string
  qor1: string
  balanceWei: bigint
  availableWei: bigint
  dailyLimitWei: bigint
  instantLeftWei: bigint
  pending: PendingWithdrawal[]
}

export async function vaultState(net: Network, address: string): Promise<VaultState> {
  const [bal, available, limit, left, next] = await Promise.all([
    evmRpc<string>(net, 'eth_getBalance', [address, 'latest']).then(BigInt),
    read<bigint>(net, address, 'available'),
    read<bigint>(net, address, 'dailyLimit'),
    read<bigint>(net, address, 'instantLeftToday'),
    read<bigint>(net, address, 'nextPendingId'),
  ])
  const ids = Array.from({ length: Number(next) }, (_, i) => BigInt(i))
  const rows = await Promise.all(
    ids.map((id) =>
      read<readonly [string, boolean, bigint, bigint]>(net, address, 'pending', [id]).then((r) => ({
        id,
        r,
      })),
    ),
  )
  const pending = rows
    .filter(({ r }) => r[1])
    .map(({ id, r }) => ({ id, to: r[0], amountWei: r[3], releaseAt: Number(r[2]) }))
  return {
    address,
    qor1: evmToQor1(address),
    balanceWei: bal,
    availableWei: available,
    dailyLimitWei: limit,
    instantLeftWei: left,
    pending,
  }
}

/** Start saving: scoped window (factory only, 1 tx, 60 blocks) + createVault{value}. Both under one Face ID. */
export async function startSaving(
  net: Network,
  acct: UnifiedAccount,
  depositUqor: bigint,
  dailyLimitUqor: bigint,
  onPhase?: (p: string) => void,
): Promise<{ window: TxOutcome; createHash?: string }> {
  const gas = 2_500_000n
  const maxFeePerGas = 250_000_000_000n
  const maxValue = depositUqor + (gas * maxFeePerGas) / WEI_PER_UQOR
  onPhase?.('Opening a one-time window to the vault factory…')
  const window = await signAndSend(
    net,
    acct,
    [openScopedWindow(acct.cosmos, VAULT_FACTORY, BigInt(VAULT_WINDOW.blocks), maxValue)],
    {
      gas: GAS.openWindow,
    },
  )
  if (window.status !== 'included') return { window }
  onPhase?.('Creating your vault…')
  const chain = defineChain({
    id: net.evmChainId,
    name: 'QoreChain',
    nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 },
    rpcUrls: { default: { http: [net.evm[0]] } },
  })
  const wallet = createWalletClient({
    account: privateKeyToAccount(acct.privateKey as `0x${string}`),
    chain,
    transport: http(net.evm[0]),
  })
  const createHash = await wallet.sendTransaction({
    to: VAULT_FACTORY,
    value: depositUqor * WEI_PER_UQOR,
    data: encodeFunctionData({
      abi: FACTORY_ABI,
      functionName: 'createVault',
      args: [dailyLimitUqor * WEI_PER_UQOR],
    }),
    gas,
    maxFeePerGas,
    maxPriorityFeePerGas: 12_500_000_000n,
  })
  return { window, createHash }
}

export function deposit(
  net: Network,
  acct: UnifiedAccount,
  vault: string,
  uqor: bigint,
  onPhase?: Parameters<typeof signAndSend>[3]['onPhase'],
) {
  return signAndSend(
    net,
    acct,
    [bankSend(acct.cosmos, evmToQor1(vault), [{ denom: 'uqor', amount: uqor.toString() }])],
    {
      gas: GAS.bankSend,
      onPhase,
    },
  )
}

async function signedAction(
  net: Network,
  acct: UnifiedAccount,
  vault: string,
  action: 0 | 1,
  a: bigint,
  b: bigint,
) {
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600)
  const nonce = await read<bigint>(net, vault, 'nonce')
  const msg = await read<`0x${string}`>(net, vault, 'message', [action, a, b, nonce, deadline])
  const what = action === 0 ? 'a vault withdrawal' : 'cancelling a vault withdrawal'
  // Key two signs the vault's own message: here, or on the paired phone when key two lives there.
  const remote = (acct as { remoteRaw?: (bytes: Uint8Array, what: string) => Promise<Uint8Array> }).remoteRaw
  const sig = remote ? await remote(hexToBytes(msg), what) : pqcSign(acct.pqc.secretKey, hexToBytes(msg))
  return {
    deadline,
    sig: `0x${[...sig].map((x) => x.toString(16).padStart(2, '0')).join('')}` as `0x${string}`,
  }
}

/** Withdraw to `to` (0x). Paid at once within today's limit; otherwise queued 24 h. */
export async function withdraw(
  net: Network,
  acct: UnifiedAccount,
  vault: string,
  to: `0x${string}`,
  uqor: bigint,
) {
  const wei = uqor * WEI_PER_UQOR
  const { deadline, sig } = await signedAction(net, acct, vault, 0, BigInt(to), wei)
  const data = encodeFunctionData({
    abi: VAULT_ABI,
    functionName: 'withdraw',
    args: [to, wei, deadline, sig],
  })
  return signAndSend(net, acct, [evmCall(acct.cosmos, vault, hexToBytes(data))], { gas: 1_200_000 })
}

export async function cancel(net: Network, acct: UnifiedAccount, vault: string, id: bigint) {
  const { deadline, sig } = await signedAction(net, acct, vault, 1, id, 0n)
  const data = encodeFunctionData({ abi: VAULT_ABI, functionName: 'cancel', args: [id, deadline, sig] })
  return signAndSend(net, acct, [evmCall(acct.cosmos, vault, hexToBytes(data))], { gas: 1_200_000 })
}

export function release(net: Network, acct: UnifiedAccount, vault: string, id: bigint) {
  const data = encodeFunctionData({ abi: VAULT_ABI, functionName: 'release', args: [id] })
  return signAndSend(net, acct, [evmCall(acct.cosmos, vault, hexToBytes(data))], { gas: GAS.crossVmCall })
}
