/**
 * The public "Try to rob me" account.
 *   pnpm tsx scripts/robme-account.ts new <robme.env>               make it (words will be published; backup code stays secret)
 *   pnpm tsx scripts/robme-account.ts fund <robme.env> <deployer.env> <uqor>   fund it from the deployer and register key two
 * Prints addresses and tx hashes only.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { newWalletSecrets, protectedAccount } from '../src/lib/chain/account'
import { bankSend } from '../src/lib/chain/msgs'
import { GAS, NETWORKS } from '../src/lib/chain/network'
import { ensureProtected } from '../src/lib/chain/protect'
import { signAndSend } from '../src/lib/chain/tx'

const net = NETWORKS.testnet
const read = (f: string) =>
  Object.fromEntries(
    readFileSync(f, 'utf8')
      .split('\n')
      .filter((l) => l.includes('=') && !l.startsWith('#'))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
  )
const [cmd, file, deployerFile, uqor] = process.argv.slice(2)

if (cmd === 'new') {
  if (existsSync(file)) throw new Error(`${file} exists`)
  const s = newWalletSecrets()
  const a = await protectedAccount(s)
  writeFileSync(
    file,
    `ROBME_MNEMONIC="${s.mnemonic}"\nROBME_BACKUP_CODE=${s.backupCode}\nROBME_QOR1=${a.cosmos}\nROBME_EVM=${a.evm}\n`,
    { mode: 0o600 },
  )
  console.log(JSON.stringify({ qor1: a.cosmos, evm: a.evm }))
} else if (cmd === 'fund') {
  const r = read(file)
  const d = read(deployerFile)
  const owner = await protectedAccount({ mnemonic: r.ROBME_MNEMONIC, backupCode: r.ROBME_BACKUP_CODE })
  const deployer = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(d.PRIVATE_KEY.slice(2), 'hex')), {
    recoveryCode: d.QORE_PQC_RECOVERY_CODE,
  })
  const fund = await signAndSend(
    net,
    deployer,
    [bankSend(deployer.cosmos, owner.cosmos, [{ denom: 'uqor', amount: uqor }])],
    { gas: Number(process.env.FUND_GAS ?? GAS.bankSend) },
  )
  console.log(`fund: ${fund.status} ${'hash' in fund ? fund.hash : ''}`)
  const p = await ensureProtected(net, owner, undefined, Number(process.env.REGISTER_GAS ?? GAS.registerKey))
  console.log(`protect: ${p.state} ${'hash' in p ? p.hash : ''}`)
} else {
  console.log('usage: new <robme.env> | fund <robme.env> <deployer.env> <uqor>')
}
