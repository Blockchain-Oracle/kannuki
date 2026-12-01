/** Probe 2: does a bank send to a contract's qor1 address raise its EVM balance? (deployer → its own vault) */
import { readFileSync } from 'node:fs'
import { unifiedAccountFromSeed } from '@qorechain/sdk'
import { bankSend } from '../src/lib/chain/msgs'
import { GAS, NETWORKS } from '../src/lib/chain/network'
import { evmRpc } from '../src/lib/chain/rest'
import { signAndSend } from '../src/lib/chain/tx'
import { evmToQor1 } from '../src/lib/recipients'

const net = NETWORKS.testnet
const env = Object.fromEntries(
  readFileSync(process.argv[2], 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
const d = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(env.PRIVATE_KEY.slice(2), 'hex')), {
  recoveryCode: env.QORE_PQC_RECOVERY_CODE,
})
const vault = '0xC4aEb5DE32F010ee590d3B7f7feB4123fD1066E4'
const before = BigInt(await evmRpc<string>(net, 'eth_getBalance', [vault, 'latest']))
const out = await signAndSend(
  net,
  d,
  [bankSend(d.cosmos, evmToQor1(vault), [{ denom: 'uqor', amount: '1000' }])],
  { gas: GAS.bankSend },
)
const after = BigInt(await evmRpc<string>(net, 'eth_getBalance', [vault, 'latest']))
console.log(
  JSON.stringify({
    to: evmToQor1(vault),
    status: out.status,
    hash: 'hash' in out ? out.hash : null,
    before: before.toString(),
    after: after.toString(),
    deltaWei: (after - before).toString(),
  }),
)
