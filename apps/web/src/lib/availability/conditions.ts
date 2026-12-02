/**
 * The availability graph's conditions: every "can't" in the app, with its one line and its fix. Generated from the
 * product spec (capability-graph.yaml); screens, server routes and refusal mapping all read this one table.
 */

import { nameLock } from '@/lib/wallet/lock-label'

export interface Condition {
  /** One line, shown where the action would be. */
  copy: string
  /** Where the fix lives: `place:/path#anchor`, `sheet:name#anchor`, `action:name`, or null when there is none. */
  fix: string | null
  fixCopy: string | null
}

const TABLE = {
  'not-protected': {
    copy: 'Not protected yet. Your 12 words alone can still move this account.',
    fix: 'action:protect',
    fixCopy: 'Protect now',
  },
  'no-funds-for-fee': {
    copy: 'You need about 0.1 QOR for the network fee.',
    fix: 'sheet:receive#starter',
    fixCopy: 'Get test QOR',
  },
  locked: { copy: 'Your wallet is locked.', fix: 'action:unlock', fixCopy: 'Unlock with Face ID' },
  'passkey-no-prf': {
    copy: "This browser can't hold your Face ID lock. Use your phone, or lock it to this browser. (Safari, or Chrome with iCloud Keychain or Google Password Manager, can hold it.)",
    fix: 'place:/start#no-prf',
    fixCopy: 'Use your phone or lock to this browser',
  },
  'key-two-on-phone': {
    copy: 'Your phone approves this.',
    fix: 'action:request-phone-approval',
    fixCopy: 'Send to my phone',
  },
  'phone-offline': {
    copy: "Your phone isn't reachable. Open the approve page on it.",
    fix: 'place:/approve',
    fixCopy: 'Show the QR again',
  },
  'refused-pqc-21': {
    copy: "Refused by the chain: the second signature didn't match this account's lock.",
    fix: 'place:/app/security#lock',
    fixCopy: 'Check your lock',
  },
  'refused-no-window': {
    copy: 'Refused by the chain: EVM payments need a one-time approval window, opened with your lock.',
    fix: null,
    fixCopy: null,
  },
  'amm-impact': {
    copy: 'This swap would move the price more than 5%. Try a smaller amount.',
    fix: 'field:amount',
    fixCopy: 'Lower the amount',
  },
  'no-pool': { copy: 'No pool trades {token} yet.', fix: null, fixCopy: null },
  insufficient: { copy: 'You have {balance} {token}.', fix: 'field:amount#max', fixCopy: 'Use max' },
  'stake-qor-only': { copy: 'Only QOR can be staked.', fix: 'sheet:swap?to=QOR', fixCopy: 'Swap to QOR' },
  unbonding: {
    copy: 'Unstaking takes 21 days. It stays protected the whole time.',
    fix: null,
    fixCopy: null,
  },
  'mainnet-testnet-only': {
    copy: "This works on testnet only for now: QoreChain hasn't switched it on for mainnet.",
    fix: 'switch:testnet',
    fixCopy: 'Switch to testnet',
  },
  'allowance-off': {
    copy: 'Small payments need Face ID. Turn on a daily allowance to skip it.',
    fix: 'place:/app/security#allowance',
    fixCopy: 'Set an allowance',
  },
  'allowance-exceeded': {
    copy: "Over today's allowance ({left} left). Approve with Face ID instead.",
    fix: 'action:approve-with-lock',
    fixCopy: 'Approve with Face ID',
  },
  'allowance-relink': {
    copy: 'Your allowance stops in {days} days. Renew it with Face ID.',
    fix: 'action:relink-allowance',
    fixCopy: 'Renew',
  },
  'allowance-expired': {
    copy: 'Your allowance ran out (the chain stops it after 30 days). Renew it with Face ID.',
    fix: 'action:relink-allowance',
    fixCopy: 'Renew',
  },
  'allowance-invalid-rule': {
    copy: 'The chain refused that allowance limit. Pick a daily limit above zero.',
    fix: 'place:/app/security#allowance',
    fixCopy: 'Change the limit',
  },
  'allowance-not-permitted': {
    copy: 'This allowance can’t make that kind of payment. Approve with Face ID instead.',
    fix: 'action:approve-with-lock',
    fixCopy: 'Approve with Face ID',
  },
  'allowance-replay': {
    copy: 'Another payment from this allowance was in flight. Try again.',
    fix: 'action:retry',
    fixCopy: 'Try again',
  },
  'allowance-failed': {
    copy: 'The chain took the request but didn’t move the money (it would have broken the allowance’s rule).',
    fix: 'action:approve-with-lock',
    fixCopy: 'Approve with Face ID',
  },
  'relayer-unavailable': {
    copy: 'Payments without Face ID are paused right now. Approve this one with Face ID.',
    fix: 'action:approve-with-lock',
    fixCopy: 'Approve with Face ID',
  },
  'vault-wait': {
    copy: 'Big withdrawals wait 24 hours. You can cancel until {time}.',
    fix: 'action:cancel-withdrawal',
    fixCopy: 'Cancel',
  },
  'ibc-relayer-idle': {
    copy: "Tokens from {chain} arrive through a relayer QoreChain doesn't run; the last one arrived {when}.",
    fix: null,
    fixCopy: null,
  },
  'bridge-unavailable': {
    copy: "QoreChain's bridge to {chain} isn't open on testnet yet.",
    fix: null,
    fixCopy: null,
  },
  'imported-seed-risk': {
    copy: 'These words belong to a wallet made elsewhere, and its lock came from the words. If they were ever typed into a website, someone may have them. Bring the funds into a protected wallet here instead.',
    fix: 'action:bring-from-qorex',
    fixCopy: 'Bring funds from QoreX',
  },
  'ai-unavailable': { copy: 'The assistant is offline. Use the buttons below.', fix: null, fixCopy: null },
  'backup-needed': {
    copy: 'Save your backup before you use real QOR. Without it, losing this device means losing the money.',
    fix: 'action:save-backup',
    fixCopy: 'Save your backup',
  },
  'browser-lock': {
    copy: 'Locked to this browser, not to your face or fingerprint. Move it to your phone to approve with Face ID.',
    fix: 'place:/approve#pair',
    fixCopy: 'Use your phone',
  },
  'mainnet-confirm': {
    copy: 'Real QOR. Vault, allowance and swap stay on testnet.',
    fix: 'switch:mainnet',
    fixCopy: 'Switch to mainnet',
  },
  'chain-unreachable': {
    copy: "Can't reach QoreChain right now. Showing balances from {time}.",
    fix: 'action:retry',
    fixCopy: 'Try again',
  },
  'sequence-mismatch': {
    copy: "This account just sent something else. We got the latest state and tried once more; it still didn't fit.",
    fix: 'action:retry',
    fixCopy: 'Try again',
  },
  'passkey-cancelled': {
    copy: 'The prompt was cancelled. Nothing was sent, and your details are kept.',
    fix: 'action:approve-with-lock',
    fixCopy: 'Try again',
  },
  'already-protected': {
    copy: 'This account is already protected. Nothing more to do.',
    fix: 'place:/app/security',
    fixCopy: 'See your protection',
  },
  'window-expired': {
    copy: 'The one-time window closed before it was used. Nothing moved. Approve again to open a fresh one.',
    fix: 'action:approve-with-lock',
    fixCopy: 'Approve again',
  },
  'readback-timeout': {
    copy: "The chain's own description didn't arrive in time. Check our summary before you approve.",
    fix: 'action:retry-readback',
    fixCopy: 'Load it again',
  },
  'ibc-mainnet-off': {
    copy: 'Sending to and from other chains is testnet only in this wallet for now.',
    fix: 'switch:testnet',
    fixCopy: 'Switch to testnet',
  },
  'starter-unavailable': {
    copy: 'Our free test QOR is running low right now. Get some from the QoreChain faucet instead.',
    fix: 'sheet:add-funds',
    fixCopy: 'Use the faucet',
  },
  'key-two-missing': {
    copy: 'This browser lost your lock (its storage was cleared). Your money is safe. Bring the lock back with your backup code.',
    fix: 'place:/start#restore',
    fixCopy: 'Restore with backup code',
  },
  'refused-other': {
    copy: 'Refused by the chain. Nothing was sent and no fee was taken.',
    fix: null,
    fixCopy: null,
  },
  'quote-moved': {
    copy: 'The price moved past your slippage limit. Nothing was swapped.',
    fix: 'action:refresh-quote',
    fixCopy: 'Get a new quote',
  },
} as const satisfies Record<string, Condition>

/**
 * The table as screens read it: the same lines, with the lock named the way this device names it ("Touch ID" on a
 * Mac, "your fingerprint" on Android).
 */
export const CONDITIONS: typeof TABLE = new Proxy(TABLE, {
  get(table, key) {
    const c = (table as Record<string | symbol, Condition | undefined>)[key]
    return c ? { ...c, copy: nameLock(c.copy), fixCopy: c.fixCopy === null ? null : nameLock(c.fixCopy) } : c
  },
})

export type ConditionId = keyof typeof CONDITIONS
