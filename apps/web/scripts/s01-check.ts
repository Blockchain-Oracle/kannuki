/**
 * S01 check against testnet, using the wallet's own chain library: a fresh Kannuki account is funded by the deployer,
 * registers key two (its first transaction), sends with both keys, and the same send signed by someone holding only
 * the 12 words is refused by the chain.
 *
 *   pnpm tsx scripts/s01-check.ts ~/.secrets/kannuki/deployer.env
 *
 * Prints addresses, tx hashes and outcomes only.
 */
import { readFileSync } from 'node:fs'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { newWalletSecrets, protectedAccount, seedOnlyAccount } from '../src/lib/chain/account'
import { bankSend } from '../src/lib/chain/msgs'
import { GAS, NETWORKS } from '../src/lib/chain/network'
import { ensureProtected } from '../src/lib/chain/protect'
import { balances, txProof } from '../src/lib/chain/reads'
import { signAndSend, simulateTx } from '../src/lib/chain/tx'

const net = NETWORKS.testnet
const envFile = process.argv[2]
if (!envFile) throw new Error('Usage: s01-check.ts <deployer.env>')
const env = Object.fromEntries(
  readFileSync(envFile, 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
const hex = env.PRIVATE_KEY.slice(2)
const deployer = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(hex, 'hex')), {
  recoveryCode: env.QORE_PQC_RECOVERY_CODE,
})

const secrets = newWalletSecrets()
const owner = await protectedAccount(secrets)
const thief = await seedOnlyAccount(secrets.mnemonic)
console.log(`fresh account ${owner.cosmos} (${owner.evm})`)

const fund = await signAndSend(
  net,
  deployer,
  [bankSend(deployer.cosmos, owner.cosmos, [{ denom: 'uqor', amount: '300000' }])],
  {
    gas: GAS.bankSend,
  },
)
console.log(
  `1. deployer funds it with 0.3 QOR: ${fund.status} ${fund.status !== 'refused' ? fund.hash : JSON.stringify(fund.refusal)}`,
)

const protect = await ensureProtected(net, owner)
console.log(`2. register key two (first tx): ${protect.state} ${'hash' in protect ? protect.hash : ''}`)

const send = await signAndSend(
  net,
  owner,
  [bankSend(owner.cosmos, deployer.cosmos, [{ denom: 'uqor', amount: '10000' }])],
  {
    gas: GAS.bankSend,
  },
)
console.log(
  `3. owner sends 0.01 QOR with both keys: ${send.status} ${send.status !== 'refused' ? send.hash : ''}`,
)
if (send.status === 'included') console.log(`   proof: ${JSON.stringify(await txProof(net, send.hash))}`)

const dryRun = await simulateTx(
  net,
  thief,
  [bankSend(thief.cosmos, deployer.cosmos, [{ denom: 'uqor', amount: '10000' }])],
  {
    gas: GAS.bankSend,
  },
)
console.log(
  `4. 12 words alone, asked of the chain without sending: ${dryRun.accepted ? 'ACCEPTED (bad)' : `refused → ${dryRun.refusal.condition} (${dryRun.refusal.codespace} ${dryRun.refusal.code})`}`,
)

const theft = await signAndSend(
  net,
  thief,
  [bankSend(thief.cosmos, deployer.cosmos, [{ denom: 'uqor', amount: '10000' }])],
  {
    gas: GAS.bankSend,
  },
)
console.log(
  `5. 12 words alone, broadcast: ${theft.status}${theft.status === 'refused' ? ` → ${theft.refusal.condition} (${theft.refusal.codespace} ${theft.refusal.code})` : ` ${theft.hash}`}`,
)

const rows = await balances(net, owner.cosmos, owner.evm)
console.log(`6. balances: ${rows.map((r) => `${r.symbol} main=${r.main} evm=${r.evm}`).join(', ')}`)
