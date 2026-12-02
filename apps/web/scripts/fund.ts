/**
 * Send test QOR from the deployer to one address (a walk's fresh wallet, the relayer, the public wallet).
 *
 *   pnpm tsx scripts/fund.ts ~/.secrets/kannuki/deployer.env <qor1… | path to an .env with ACCOUNT_QOR1> <QOR>
 *
 * Prints the address, the amount and the transaction hash only.
 */
import { existsSync, readFileSync } from 'node:fs'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { bankSend } from '../src/lib/chain/msgs'
import { GAS, NETWORKS, QOR } from '../src/lib/chain/network'
import { signAndSend } from '../src/lib/chain/tx'

const net = NETWORKS.testnet
const read = (f: string) =>
  Object.fromEntries(
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => l.includes('=') && !l.startsWith('#'))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
  )
const [deployerFile, target, amount] = process.argv.slice(2)
if (!deployerFile || !target || !amount)
  throw new Error('Usage: fund.ts <deployer.env> <qor1 | file.env> <QOR>')
const d = read(deployerFile)
const to = existsSync(target) ? (read(target).ACCOUNT_QOR1 ?? read(target).ROBME_QOR1) : target
if (!/^qor1[02-9ac-hj-np-z]{38}$/.test(to ?? '')) throw new Error('Not a qor1 address')
const deployer = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(d.PRIVATE_KEY.slice(2), 'hex')), {
  recoveryCode: d.QORE_PQC_RECOVERY_CODE,
})
const uqor = BigInt(Math.round(Number(amount) * 1e6))
const out = await signAndSend(
  net,
  deployer,
  [bankSend(deployer.cosmos, to, [{ denom: QOR.denom, amount: uqor.toString() }])],
  { gas: GAS.bankSend },
)
console.log(`${amount} QOR to ${to}: ${out.status} ${'hash' in out && out.hash ? out.hash : ''}`)
if (out.status !== 'included') process.exit(1)
