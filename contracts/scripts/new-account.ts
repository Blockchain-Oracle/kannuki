/**
 * Make a new QoreChain testnet account for one of Kannuki's server roles (the deployer and starter-funds account,
 * the allowance relayer) the same way the wallet makes users' accounts: the secp256k1 key comes from 12 random words,
 * and the ML-DSA-87 key from a separate random recovery code, never from the words.
 *
 *   pnpm tsx scripts/new-account.ts <path/to/role.env>
 *
 * Writes the words, the private key and the recovery code to that file (mode 600, refuses to overwrite) in the
 * variable names `scripts/window.ts` reads, and prints only the addresses.
 */
import { existsSync, writeFileSync } from 'node:fs'
import {
  deriveUnifiedAccount,
  generateMnemonic,
  generatePqcRecoveryCode,
  unifiedAccountFromSeed,
} from '@qorechain/sdk'

const out = process.argv[2]
if (!out) throw new Error('Usage: tsx scripts/new-account.ts <path/to/role.env>')
if (existsSync(out)) throw new Error(`${out} already exists; refusing to overwrite a key file`)

const mnemonic = generateMnemonic()
const hd = await deriveUnifiedAccount(mnemonic, 0)
const recoveryCode = generatePqcRecoveryCode()
const privateKey = hd.privateKey
const account = unifiedAccountFromSeed(Uint8Array.from(Buffer.from(privateKey.slice(2), 'hex')), {
  recoveryCode,
})

writeFileSync(
  out,
  [
    `QORE_NETWORK=testnet`,
    `PRIVATE_KEY=${privateKey}`,
    `QORE_PQC_RECOVERY_CODE=${recoveryCode}`,
    `# The 12 words, kept only to restore the classical key; scripts use PRIVATE_KEY + the recovery code.`,
    `ACCOUNT_MNEMONIC="${mnemonic}"`,
    `ACCOUNT_QOR1=${account.cosmos}`,
    `ACCOUNT_EVM=${account.evm}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
)
console.log(JSON.stringify({ qor1: account.cosmos, evm: account.evm }))
