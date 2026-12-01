/**
 * What a thief holding only the 12 words can try. Each attack is signed here, in the visitor's browser, with
 * key one and the key two every other wallet derives from the words; the signed bytes then go to QoreChain (through
 * /api/rob, which records the chain's own answer).
 */
import { generatePqcKeypair, pqcSign, rotatePqcKeyMsg, rotationSignBytes } from '@qorechain/sdk'
import { seedOnlyAccount } from '@/lib/chain/account'
import { bankSend, openScopedWindow } from '@/lib/chain/msgs'
import { GAS, type Network } from '@/lib/chain/network'
import { accountSequence, signTx } from '@/lib/chain/tx'

export type AttackId = 'send' | 'rotate' | 'window'

export const ATTACKS: Record<AttackId, { title: string; what: string }> = {
  send: { title: 'Send everything', what: 'Sign a transfer of the whole balance with the 12 words.' },
  rotate: { title: 'Change the lock', what: 'Replace the account’s second key with a new one you control.' },
  window: {
    title: 'Open the EVM side',
    what: 'Open an EVM window so a 0x transaction could move the money.',
  },
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

/** Build and sign one attack. `to` is where the thief wants the money (any qor1). */
export async function signAttack(
  net: Network,
  words: string,
  attack: AttackId,
  balanceUqor: bigint,
  to: string,
  /** Which account of the words to attack, and the address it must be (the self-test attacks the account on screen). */
  target: { index: number; qor1?: string } = { index: 0 },
): Promise<{ txBytes: string; hash: string }> {
  const thief = await seedOnlyAccount(words, target.index)
  if (target.qor1 && thief.cosmos !== target.qor1) throw new Error('The words don’t lead to this account.')
  const seq = await accountSequence(net, thief.cosmos)
  if (!seq) throw new Error('The public account has no funds yet')
  let msg: ReturnType<typeof bankSend>
  let gas: number
  if (attack === 'send') {
    const amount = balanceUqor > 60_000n ? balanceUqor - 60_000n : 1n
    msg = bankSend(thief.cosmos, to, [{ denom: 'uqor', amount: amount.toString() }])
    gas = GAS.bankSend
  } else if (attack === 'rotate') {
    const next = generatePqcKeypair()
    const bytes = new TextEncoder().encode(
      rotationSignBytes(net.chainId, 1, thief.cosmos, thief.pqc.publicKey, next.publicKey),
    )
    msg = rotatePqcKeyMsg({
      sender: thief.cosmos,
      oldPublicKey: thief.pqc.publicKey,
      newPublicKey: next.publicKey,
      oldSignature: pqcSign(thief.pqc.secretKey, bytes),
      newSignature: pqcSign(next.secretKey, bytes),
    })
    gas = GAS.registerKey
  } else {
    msg = openScopedWindow(thief.cosmos, thief.evm, 600n, 50_000_000n)
    gas = GAS.openWindow
  }
  const { raw, hash } = await signTx(net, thief, [msg], seq, { gas })
  return { txBytes: toBase64(raw), hash }
}
