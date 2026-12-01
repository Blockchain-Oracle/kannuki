/**
 * Probe the vault on testnet end to end, as the wallet will use it:
 *   1. open a one-transaction EVM window scoped to the factory (60 blocks, value = deposit + gas) and call
 *      `createVault{value}` under it (does a scoped window accept a contract creation inside the factory call?);
 *   2. withdraw a small amount with a `MsgCrossVMCall` (no window, hybrid-signed) carrying the owner's ML-DSA-87
 *      signature, which the vault checks with `pqcVerify` against `pqcKeyStatus`.
 *
 *   pnpm tsx --env-file=.env scripts/probe-vault.ts <factory 0x…>
 *
 * Uses the account in .env (PRIVATE_KEY + QORE_PQC_RECOVERY_CODE). Prints tx hashes and the vault address only.
 */
import { StargateClient } from '@cosmjs/stargate'
import { evmWindowStatus } from '@qorechain/evm'
import {
  closeEvmWindowMsg,
  EthNativeSigner,
  msg,
  openEvmWindowMsg,
  pqcSign,
  unifiedAccountFromSeed,
} from '@qorechain/sdk'
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  encodeFunctionData,
  hexToBytes,
  http,
  parseAbi,
  parseEther,
} from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const REST = 'https://api-testnet.qore.host'
const RPC = 'https://rpc-testnet.qore.host'
const EVM = 'https://evm-testnet.qore.host'
const CHAIN_ID = 'qorechain-diana'
const diana = defineChain({
  id: 9800,
  name: 'QoreChain Testnet',
  nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 },
  rpcUrls: { default: { http: [EVM] } },
})
const factoryAbi = parseAbi([
  'function createVault(uint256 dailyLimit) payable returns (address)',
  'function vaultOf(address owner) view returns (address)',
])
const vaultAbi = parseAbi([
  'function nonce() view returns (uint256)',
  'function message(uint8 action, uint256 a, uint256 b, uint256 nonce, uint256 deadline) view returns (bytes)',
  'function withdraw(address to, uint256 amount, uint256 deadline, bytes signature) returns (bool, uint256)',
])

const factory = process.argv[2] as `0x${string}`
if (!factory?.startsWith('0x')) throw new Error('Usage: probe-vault.ts <factory 0x…>')
const key = process.env.PRIVATE_KEY as `0x${string}`
const acc = unifiedAccountFromSeed(hexToBytes(key), { recoveryCode: process.env.QORE_PQC_RECOVERY_CODE })
const pub = createPublicClient({ chain: diana, transport: http(EVM) })
const wallet = createWalletClient({ account: privateKeyToAccount(key), chain: diana, transport: http(EVM) })

async function native(
  messages: Parameters<EthNativeSigner['sign']>[0]['messages'],
  gas: number,
): Promise<string> {
  const body = (await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`).then((r) => r.json())) as {
    account: { base_account?: Record<string, string> } & Record<string, string>
  }
  const a = body.account.base_account ?? body.account
  const signer = new EthNativeSigner(acc, { signMode: 'hybrid', rest: REST })
  const t = await StargateClient.connect(RPC)
  try {
    const res = await signer.signAndBroadcast(t, {
      chainId: CHAIN_ID,
      accountNumber: BigInt(a.account_number),
      sequence: BigInt(a.sequence),
      fee: { amount: [{ denom: 'uqor', amount: String(Math.ceil(gas / 10)) }], gas: String(gas) },
      messages,
    })
    return res.transactionHash
  } finally {
    t.disconnect()
  }
}

const deposit = parseEther('0.2')
const dailyLimit = parseEther('0.05')
const gas = 2_500_000n
const maxFeePerGas = 250_000_000_000n

let vault = (await pub.readContract({
  address: factory,
  abi: factoryAbi,
  functionName: 'vaultOf',
  args: [acc.evm as `0x${string}`],
})) as `0x${string}`
if (/^0x0{40}$/.test(vault)) {
  const before = await evmWindowStatus({ rest: REST, address: acc.cosmos })
  if (before.live) console.log(`closed old window: ${await native([closeEvmWindowMsg(acc.cosmos)], 250_000)}`)
  const maxValueUqor = deposit / 1_000_000_000_000n + (gas * maxFeePerGas) / 1_000_000_000_000n
  const opened = await native(
    [
      openEvmWindowMsg({
        sender: acc.cosmos,
        blocks: 60n,
        maxTxs: 1n,
        maxValue: maxValueUqor,
        allowedTargets: [factory],
      }),
    ],
    250_000,
  )
  console.log(`scoped window (factory only, 1 tx, 60 blocks): ${opened}`)
  const hash = await wallet.sendTransaction({
    to: factory,
    value: deposit,
    data: encodeFunctionData({ abi: factoryAbi, functionName: 'createVault', args: [dailyLimit] }),
    gas,
    maxFeePerGas,
    maxPriorityFeePerGas: 12_500_000_000n,
  })
  const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 })
  console.log(
    `createVault under the scoped window: ${hash} status=${receipt.status} gasUsed=${receipt.gasUsed}`,
  )
  vault = (await pub.readContract({
    address: factory,
    abi: factoryAbi,
    functionName: 'vaultOf',
    args: [acc.evm as `0x${string}`],
  })) as `0x${string}`
}
console.log(`vault: ${vault} balance=${await pub.getBalance({ address: vault })}`)

// 2. Small withdrawal through the owner's own cross-VM call, authorised by an ML-DSA-87 signature.
const amount = parseEther('0.01')
const deadline = BigInt(Math.floor(Date.now() / 1000) + 600)
const n = (await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'nonce' })) as bigint
const message = (await pub.readContract({
  address: vault,
  abi: vaultAbi,
  functionName: 'message',
  args: [0, BigInt(acc.evm), amount, n, deadline],
})) as `0x${string}`
const signature = pqcSign(acc.pqc.secretKey, hexToBytes(message))
const payload = hexToBytes(
  encodeFunctionData({
    abi: vaultAbi,
    functionName: 'withdraw',
    args: [acc.evm as `0x${string}`, amount, deadline, `0x${Buffer.from(signature).toString('hex')}`],
  }),
)
const call = msg.crossvm.crossVmCall({
  sender: acc.cosmos,
  sourceVm: 'cosmwasm',
  targetVm: 'evm',
  targetContract: vault,
  payload,
  funds: [],
  async: false,
})
console.log(`withdraw via cross-VM call (pqcVerify on chain): ${await native([call], 1_200_000)}`)
console.log(
  `vault balance after: ${await pub.getBalance({ address: vault })} nonce=${await pub.readContract({ address: vault, abi: vaultAbi, functionName: 'nonce' })}`,
)
