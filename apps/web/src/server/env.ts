import 'server-only'
import { z } from 'zod'

/**
 * Server-only settings (Coolify env; never in the client or git). The starter account is Kannuki's testnet deployer:
 * its key two comes from a recovery code, like every Kannuki account.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  STARTER_PRIVATE_KEY: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/)
    .optional(),
  STARTER_RECOVERY_CODE: z.string().startsWith('QRC1').optional(),
  /** Test QOR given to each new wallet, in uqor. */
  STARTER_QOR_UQOR: z.coerce.bigint().default(1_000_000n),
  /** Test fUSD given to each new wallet (bank form), in base units; skipped when the treasury has none. */
  STARTER_FUSD: z.coerce.bigint().default(5_000_000n),
  /** The allowance relayer: a separate testnet account that only broadcasts allowance payments and pays their fee. */
  RELAYER_PRIVATE_KEY: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/)
    .optional(),
  RELAYER_RECOVERY_CODE: z.string().startsWith('QRC1').optional(),
  /** Salt for hashing visitor IPs before they touch the database. */
  IP_HASH_SALT: z.string().min(16).default('kannuki-dev-salt-change-me'),
})

let cached: z.infer<typeof schema> | null = null

export function serverEnv(): z.infer<typeof schema> {
  cached ??= schema.parse({
    DATABASE_URL: process.env.DATABASE_URL || undefined,
    STARTER_PRIVATE_KEY: process.env.STARTER_PRIVATE_KEY || undefined,
    STARTER_RECOVERY_CODE: process.env.STARTER_RECOVERY_CODE || undefined,
    STARTER_QOR_UQOR: process.env.STARTER_QOR_UQOR || undefined,
    STARTER_FUSD: process.env.STARTER_FUSD || undefined,
    IP_HASH_SALT: process.env.IP_HASH_SALT || undefined,
    RELAYER_PRIVATE_KEY: process.env.RELAYER_PRIVATE_KEY || undefined,
    RELAYER_RECOVERY_CODE: process.env.RELAYER_RECOVERY_CODE || undefined,
  })
  return cached
}
