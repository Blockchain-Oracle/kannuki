/** Probe: the chain's read-back for a send from the public rob-me account (a query; nothing is signed or sent). */
import { bankSend } from '../src/lib/chain/msgs'
import { GAS, NETWORKS } from '../src/lib/chain/network'
import { readbackFor } from '../src/lib/chain/readback'

const from = 'qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926'
const screens = await readbackFor(
  NETWORKS.testnet,
  from,
  [bankSend(from, 'qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv', [{ denom: 'uqor', amount: '1500000' }])],
  GAS.bankSend,
)
console.log(JSON.stringify(screens, null, 1))
