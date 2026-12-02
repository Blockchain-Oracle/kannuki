/**
 * Register an account's own second key on QoreChain testnet (its first transaction), for a server account that has
 * just been funded: the allowance relayer, a new deployer.
 *
 *   pnpm tsx scripts/register.ts ~/.secrets/kannuki/relayer.env
 *
 * Prints the address, the outcome and the transaction hash only.
 */
import { readFileSync } from 'node:fs'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { NETWORKS } from '../src/lib/chain/network'
import { ensureProtected } from '../src/lib/chain/protect'

const file = process.argv[2]
if (!file) throw new Error('Usage: register.ts <account.env>')
const env = Object.fromEntries(
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
const account = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(env.PRIVATE_KEY.slice(2), 'hex')), {
  recoveryCode: env.QORE_PQC_RECOVERY_CODE,
})
const p = await ensureProtected(NETWORKS.testnet, account)
console.log(`${account.cosmos}: ${p.state} ${'hash' in p && p.hash ? p.hash : ''}`)
if (p.state !== 'protected') process.exit(1)
