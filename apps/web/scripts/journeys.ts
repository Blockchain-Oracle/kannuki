/**
 * Every money journey, once, on testnet, with the wallet's own chain library: a fresh Kannuki account is funded by the
 * deployer, registers key two, then sends, makes a two-step transaction, swaps, stakes with a lock, starts a savings
 * vault (scoped EVM window), deposits, withdraws (checked by pqcVerify), calls a contract on the native lane the way
 * the extension does for an app, links a daily allowance, and finally the same account is attacked with its 12 words
 * alone.
 *
 *   pnpm tsx scripts/journeys.ts ~/.secrets/kannuki/deployer.env [QOR to fund, default 30]
 *
 * Prints addresses, transaction hashes and outcomes only. The fresh account's secrets are written beside the deployer
 * file (mode 600) so the account can be opened again; they are never printed.
 */
import { chmodSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { encodeFunctionData, erc20Abi, type Hex, hexToBytes, parseUnits } from 'viem'
import { newWalletSecrets, protectedAccount, seedOnlyAccount } from '../src/lib/chain/account'
import { allowanceLink } from '../src/lib/chain/allowance'
import { bankSend, evmCall } from '../src/lib/chain/msgs'
import { FEST_TOKENS, GAS, NETWORKS, QOR } from '../src/lib/chain/network'
import { ensureProtected } from '../src/lib/chain/protect'
import { balances } from '../src/lib/chain/reads'
import { evmRpc } from '../src/lib/chain/rest'
import { stakeMsgs, validators } from '../src/lib/chain/staking'
import { bestQuote, DEFAULT_SLIPPAGE_BPS, listPools, swapMsgs } from '../src/lib/chain/swap'
import { signAndSend, simulateTx, type TxOutcome } from '../src/lib/chain/tx'
import { deposit, startSaving, withdraw } from '../src/lib/chain/vault'
import { crossVmGas } from '../src/lib/connect/requests'

const net = NETWORKS.testnet
const envFile = process.argv[2]
if (!envFile) throw new Error('Usage: journeys.ts <deployer.env> [QOR]')
const fundQor = Number(process.argv[3] ?? 30)
const env = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
const deployer = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(env.PRIVATE_KEY.slice(2), 'hex')), {
  recoveryCode: env.QORE_PQC_RECOVERY_CODE,
})

const PUBLIC_WALLET = 'qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926'
const PUBLIC_WALLET_EVM = '0x753cd4119246d2a7a46c4f6baa45d6fa6e436be0' as Hex
const fUSD = FEST_TOKENS[0]
const uqor = (qor: number) => BigInt(Math.round(qor * 1e6))
const coin = (qor: number) => ({ denom: QOR.denom, amount: uqor(qor).toString() })

const rows: string[] = []
const say = (what: string, o: TxOutcome | { status: string; hash?: string | null }) => {
  const hash = 'hash' in o && o.hash ? o.hash : ''
  const note =
    o.status === 'included' || o.status === 'unknown'
      ? o.status
      : `${o.status}${'refusal' in o ? ` (${o.refusal.codespace} ${o.refusal.code}: ${o.refusal.condition})` : ''}`
  console.log(`${what}: ${note} ${hash}`)
  rows.push(`| ${what} | ${note} | ${hash ? `\`${hash}\`` : '—'} |`)
  return o.status === 'included'
}
const step = async (name: string, fn: () => Promise<void>) => {
  try {
    await fn()
  } catch (e) {
    console.log(`${name}: ERROR ${e instanceof Error ? e.message : String(e)}`)
    rows.push(`| ${name} | error | — |`)
  }
}

const secrets = newWalletSecrets()
const owner = await protectedAccount(secrets)
const thief = await seedOnlyAccount(secrets.mnemonic)
const keep = join(
  dirname(envFile),
  `journeys-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`,
)
writeFileSync(keep, JSON.stringify({ qor1: owner.cosmos, evm: owner.evm, ...secrets }), { mode: 0o600 })
chmodSync(keep, 0o600)
console.log(`account ${owner.cosmos} (${owner.evm})`)
rows.push(`| Account | \`${owner.cosmos}\` | \`${owner.evm}\` |`)

await step('Funded by the deployer', async () => {
  say(
    `Funded with ${fundQor} QOR by the deployer`,
    await signAndSend(net, deployer, [bankSend(deployer.cosmos, owner.cosmos, [coin(fundQor)])], {
      gas: GAS.bankSend,
    }),
  )
})

await step('Key two registered', async () => {
  const p = await ensureProtected(net, owner)
  console.log(`Key two registered (first transaction): ${p.state} ${'hash' in p ? (p.hash ?? '') : ''}`)
  rows.push(
    `| Key two registered as the account's first transaction | ${p.state} | ${'hash' in p && p.hash ? `\`${p.hash}\`` : '—'} |`,
  )
})

await step('Send', async () => {
  say(
    'Send 0.5 QOR with both keys',
    await signAndSend(net, owner, [bankSend(owner.cosmos, PUBLIC_WALLET, [coin(0.5)])], {
      gas: GAS.bankSend,
    }),
  )
})

const vals = await validators(net).catch(() => [])
const validator = vals[0]?.address

await step('Two steps in one transaction', async () => {
  if (!validator) throw new Error('no validator')
  const stake = stakeMsgs(owner.cosmos, validator, uqor(1), 0)
  say(
    'Pay 0.01 QOR and stake 1 QOR in one transaction (what an app asks through kannuki_signAndBroadcast)',
    await signAndSend(net, owner, [bankSend(owner.cosmos, PUBLIC_WALLET, [coin(0.01)]), ...stake.msgs], {
      gas: GAS.bankSend + stake.gas,
      memo: 'Connect demo',
    }),
  )
})

await step('Swap', async () => {
  const pools = await listPools(net)
  const best = await bestQuote(net, pools, QOR.denom, `erc20:${fUSD.address}`, uqor(2))
  if (!best.ok) throw new Error(`no quote: ${best.reason}`)
  const main = (await balances(net, owner.cosmos, owner.evm)).find((b) => b.denom === QOR.denom)?.main ?? 0n
  const built = await swapMsgs(net, owner, best.quote, DEFAULT_SLIPPAGE_BPS, main)
  say('Swap 2 QOR to fUSD on the AMM', await signAndSend(net, owner, built.msgs, { gas: built.gas }))
})

await step('Stake and lock', async () => {
  if (!validator) throw new Error('no validator')
  const built = stakeMsgs(owner.cosmos, validator, uqor(10), 3)
  say(
    'Stake 10 QOR and lock it for 3 months (staking tier) in one transaction',
    await signAndSend(net, owner, built.msgs, { gas: built.gas }),
  )
})

let vault: string | undefined
await step('Savings vault', async () => {
  const started = await startSaving(net, owner, uqor(5), uqor(2))
  say('EVM window scoped to the vault factory: one transaction, a fee budget and no money', started.window)
  console.log(`createVault inside that window: ${started.created ?? 'not sent'} ${started.createHash ?? ''}`)
  rows.push(
    `| createVault inside that window (empty: no money rides in a window) | ${started.created ?? 'not sent'} | ${started.createHash ? `\`${started.createHash}\`` : '—'} |`,
  )
  if (started.deposit) say('First deposit of 5 QOR, a bank send signed with both keys', started.deposit)
  vault = started.vault?.address
  if (vault) rows.push(`| The vault | \`${vault}\` | — |`)
})

await step('Vault deposit and withdrawals', async () => {
  if (!vault) throw new Error('no vault')
  say('Vault deposit of 1 QOR (bank send to the vault)', await deposit(net, owner, vault, uqor(1)))
  say(
    'Vault withdrawal of 1 QOR, within the daily limit, checked by pqcVerify (MsgCrossVMCall, no window)',
    await withdraw(net, owner, vault, owner.evm as Hex, uqor(1)),
  )
  say(
    'Vault withdrawal of 3 QOR, above the limit: queued for 24 hours',
    await withdraw(net, owner, vault, owner.evm as Hex, uqor(3)),
  )
})

await step('Contract call on the native lane', async () => {
  // Exactly what the extension sends for an EVM app's eth_sendTransaction: MsgCrossVMCall, both keys, no EVM window.
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: 'approve',
    args: [PUBLIC_WALLET_EVM, parseUnits('1', fUSD.decimals)],
  })
  const gas = await crossVmGas(net, owner.evm, fUSD.address, data)
  if (!gas) throw new Error('the call would fail')
  const ok = say(
    'fUSD.approve(spender, 1 fUSD) from EVM code, sent as MsgCrossVMCall (both keys, no EVM window)',
    await signAndSend(net, owner, [evmCall(owner.cosmos, fUSD.address, hexToBytes(data))], { gas }),
  )
  if (ok) {
    const read = encodeFunctionData({
      abi: erc20Abi,
      functionName: 'allowance',
      args: [owner.evm as Hex, PUBLIC_WALLET_EVM],
    })
    const allowance = BigInt(
      await evmRpc<string>(net, 'eth_call', [{ to: fUSD.address, data: read }, 'latest']),
    )
    console.log(
      `  the token now records an allowance of ${allowance} from the account's own 0x: msg.sender was the account`,
    )
    rows.push(
      `| …and fUSD.allowance(account, spender) read back | ${allowance > 0n ? `${allowance} (the contract saw the account's own 0x)` : 'unchanged'} | — |`,
    )
  }
})

await step('Daily allowance', async () => {
  // The wallet keeps the allowance key in the browser; here only the on-chain link matters, so the key is dropped.
  const link = await allowanceLink(net, owner, { perTx: uqor(1), daily: uqor(3) })
  say(
    'Daily allowance linked: 1 QOR a payment, 3 QOR a day (abstract-account key with a spending rule)',
    await signAndSend(net, owner, link.msgs, { gas: link.gas }),
  )
  link.seed.fill(0)
})

await step('The 12 words alone', async () => {
  const msgs = [bankSend(thief.cosmos, deployer.cosmos, [coin(1)])]
  const dry = await simulateTx(net, thief, msgs, { gas: GAS.bankSend })
  console.log(
    `12 words alone, asked of the chain: ${dry.accepted ? 'ACCEPTED (bad)' : `refused (${dry.refusal.codespace} ${dry.refusal.code})`}`,
  )
  const theft = await signAndSend(net, thief, msgs, { gas: GAS.bankSend })
  say('The same account attacked with its 12 words alone: send 1 QOR', theft)
})

const out = join(
  process.cwd(),
  '..',
  '..',
  'context',
  'e2e',
  `journeys-${new Date().toISOString().slice(0, 10)}.md`,
)
writeFileSync(
  out,
  `# Funded journeys on testnet (${new Date().toISOString()})\n\nRun with \`apps/web/scripts/journeys.ts\`, the wallet's own chain library.\n\n| What | Outcome | Transaction |\n|---|---|---|\n${rows.join('\n')}\n`,
)
console.log(`\nwritten to ${out}`)
