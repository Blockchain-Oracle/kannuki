/**
 * Give the public "Try to rob me" wallet a real life, so "Look around" shows a working wallet and not an empty one:
 * funded by the deployer, then, signed by its owner with both keys, a swap, a stake locked for three months, a
 * savings vault with a deposit, one withdrawal inside the daily limit and one above it (queued for 24 hours, so it
 * comes due during judging). Its 12 words stay published; none of this can be moved with them alone.
 *
 *   pnpm tsx scripts/public-wallet.ts ~/.secrets/kannuki/robme.env ~/.secrets/kannuki/deployer.env [QOR, default 20]
 *
 * Prints addresses, hashes and outcomes only, and writes them to context/e2e/public-wallet-<date>.md.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import type { Hex } from 'viem'
import { protectedAccount } from '../src/lib/chain/account'
import { bankSend } from '../src/lib/chain/msgs'
import { FEST_TOKENS, GAS, NETWORKS, QOR } from '../src/lib/chain/network'
import { ensureProtected } from '../src/lib/chain/protect'
import { balances, vaultOf } from '../src/lib/chain/reads'
import { stakeMsgs, validators } from '../src/lib/chain/staking'
import { bestQuote, DEFAULT_SLIPPAGE_BPS, listPools, swapMsgs } from '../src/lib/chain/swap'
import { signAndSend, type TxOutcome } from '../src/lib/chain/tx'
import { deposit, startSaving, withdraw } from '../src/lib/chain/vault'

const net = NETWORKS.testnet
const read = (f: string) =>
  Object.fromEntries(
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => l.includes('=') && !l.startsWith('#'))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
  )
const [robmeFile, deployerFile, qorArg] = process.argv.slice(2)
if (!robmeFile || !deployerFile) throw new Error('Usage: public-wallet.ts <robme.env> <deployer.env> [QOR]')
const fundQor = Number(qorArg ?? 20)
const r = read(robmeFile)
const d = read(deployerFile)
const owner = await protectedAccount({ mnemonic: r.ROBME_MNEMONIC, backupCode: r.ROBME_BACKUP_CODE })
const deployer = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(d.PRIVATE_KEY.slice(2), 'hex')), {
  recoveryCode: d.QORE_PQC_RECOVERY_CODE,
})
const uqor = (qor: number) => BigInt(Math.round(qor * 1e6))
const coin = (qor: number) => ({ denom: QOR.denom, amount: uqor(qor).toString() })
const fUSD = FEST_TOKENS[0]

const rows: string[] = [`| The public wallet | \`${owner.cosmos}\` | \`${owner.evm}\` |`]
const say = (what: string, o: TxOutcome) => {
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

console.log(`public wallet ${owner.cosmos}`)
if (fundQor > 0)
  await step('Funded', async () => {
    say(
      `Funded with ${fundQor} QOR by the deployer`,
      await signAndSend(net, deployer, [bankSend(deployer.cosmos, owner.cosmos, [coin(fundQor)])], {
        gas: GAS.bankSend,
      }),
    )
  })
await step('Key two', async () => {
  const p = await ensureProtected(net, owner)
  console.log(`Key two: ${p.state}`)
})

await step('Swap', async () => {
  const pools = await listPools(net)
  const best = await bestQuote(net, pools, QOR.denom, `erc20:${fUSD.address}`, uqor(1))
  if (!best.ok) throw new Error(`no quote: ${best.reason}`)
  const main = (await balances(net, owner.cosmos, owner.evm)).find((b) => b.denom === QOR.denom)?.main ?? 0n
  const built = await swapMsgs(net, owner, best.quote, DEFAULT_SLIPPAGE_BPS, main)
  say('Swap 1 QOR to fUSD', await signAndSend(net, owner, built.msgs, { gas: built.gas }))
})

await step('Stake and lock', async () => {
  const validator = (await validators(net))[0]?.address
  if (!validator) throw new Error('no validator')
  const built = stakeMsgs(owner.cosmos, validator, uqor(10), 3)
  say('Stake 10 QOR, locked for 3 months', await signAndSend(net, owner, built.msgs, { gas: built.gas }))
})

let vault = (await vaultOf(net, owner.evm).catch(() => null))?.address
await step('Savings vault', async () => {
  if (vault) {
    say('Vault deposit of 4 QOR', await deposit(net, owner, vault, uqor(4)))
    return
  }
  const started = await startSaving(net, owner, uqor(4), uqor(2))
  say('EVM window scoped to the vault factory: one transaction, a fee budget and no money', started.window)
  console.log(`createVault, 2 QOR a day: ${started.created ?? 'not sent'} ${started.createHash ?? ''}`)
  rows.push(
    `| createVault (empty), 2 QOR a day | ${started.created ?? 'not sent'} | ${started.createHash ? `\`${started.createHash}\`` : '—'} |`,
  )
  if (started.deposit) say('First deposit of 4 QOR, a bank send signed with both keys', started.deposit)
  vault = started.vault?.address
})
if (vault) rows.push(`| The vault | \`${vault}\` | — |`)

await step('Withdrawals', async () => {
  if (!vault) throw new Error('no vault')
  say(
    'Withdraw 1 QOR, inside the daily limit (pqcVerify)',
    await withdraw(net, owner, vault, owner.evm as Hex, uqor(1)),
  )
  say(
    'Withdraw 2.5 QOR, above what is left today: queued for 24 hours',
    await withdraw(net, owner, vault, owner.evm as Hex, uqor(2.5)),
  )
})

const out = join(
  process.cwd(),
  '..',
  '..',
  'context',
  'e2e',
  `public-wallet-${new Date().toISOString().slice(0, 10)}.md`,
)
writeFileSync(
  out,
  `# The public wallet's own journeys (${new Date().toISOString()})\n\n| What | Outcome | Transaction |\n|---|---|---|\n${rows.join('\n')}\n`,
)
console.log(`\nwritten to ${out}`)
