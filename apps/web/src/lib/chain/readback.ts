/**
 * The chain's own plain-language rendering of a transaction before it is signed (`/qorechain/pqc/v1/textual_sign_doc`,
 * a query that writes and verifies nothing). The same messages and fee are rendered in SIGN_MODE_TEXTUAL for the
 * account's on-chain key; Kannuki then signs the DIRECT transaction, so this is a second opinion on what the messages
 * say, shown beside Kannuki's own sentence. Null when the account isn't on chain yet or the node doesn't answer in time.
 */
import type { EncodeObject } from '@qorechain/sdk'
import { SignMode } from 'cosmjs-types/cosmos/tx/signing/v1beta1/signing'
import { AuthInfo, TxBody, TxRaw } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { feeFor, type Network } from './network'
import { chainReadback, type ReadbackScreen } from './reads'
import { registry } from './registry'
import { restGetOrNull } from './rest'

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export async function readbackFor(
  net: Network,
  qor1: string,
  msgs: EncodeObject[],
  gas: number,
): Promise<ReadbackScreen[] | null> {
  const acct = await restGetOrNull<{
    account?: { pub_key?: { '@type': string; key: string }; account_number?: string; sequence?: string }
  }>(net, `/cosmos/auth/v1beta1/accounts/${qor1}`)
  const a = acct?.account
  if (!a?.pub_key?.key || a.account_number === undefined) return null
  const key = unb64(a.pub_key.key)
  const reg = registry()
  const bodyBytes = TxBody.encode(
    TxBody.fromPartial({ messages: msgs.map((m) => reg.encodeAsAny(m)) }),
  ).finish()
  const fee = feeFor(gas)
  const authInfoBytes = AuthInfo.encode(
    AuthInfo.fromPartial({
      signerInfos: [
        {
          // PubKey { bytes key = 1 }: tag 0x0a, length, bytes.
          publicKey: { typeUrl: a.pub_key['@type'], value: Uint8Array.from([0x0a, key.length, ...key]) },
          modeInfo: { single: { mode: SignMode.SIGN_MODE_TEXTUAL } },
          sequence: BigInt(a.sequence ?? '0'),
        },
      ],
      fee: { amount: fee.amount, gasLimit: BigInt(gas) },
    }),
  ).finish()
  const txBytes = TxRaw.encode({ bodyBytes, authInfoBytes, signatures: [] }).finish()
  try {
    const screens = await chainReadback(net, {
      tx_bytes: b64(txBytes),
      public_key: a.pub_key,
      account_number: a.account_number,
      sequence: a.sequence ?? '0',
    })
    return screens.length ? screens : null
  } catch {
    return null
  }
}
