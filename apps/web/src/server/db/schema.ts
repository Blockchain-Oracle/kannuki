import { index, integer, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

/** One starter grant per address (testnet test QOR for a new wallet). */
export const starterGrants = pgTable(
  'starter_grants',
  {
    id: serial('id').primaryKey(),
    network: text('network').notNull(),
    address: text('address').notNull(),
    ipHash: text('ip_hash').notNull(),
    txHash: text('tx_hash'),
    status: text('status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('starter_grants_net_addr').on(t.network, t.address),
    index('starter_grants_ip').on(t.ipHash),
  ],
)

/** Attempts on the public "Try to rob me" wallet: what was tried and the chain's answer. */
export const robAttempts = pgTable(
  'rob_attempts',
  {
    id: serial('id').primaryKey(),
    network: text('network').notNull(),
    action: text('action').notNull(),
    codespace: text('codespace'),
    code: integer('code'),
    txHash: text('tx_hash'),
    ipHash: text('ip_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('rob_attempts_created').on(t.createdAt)],
)

/** Comments left after an attempt (plain text, no names). */
export const robComments = pgTable(
  'rob_comments',
  {
    id: serial('id').primaryKey(),
    attemptId: integer('attempt_id').notNull(),
    body: text('body').notNull(),
    ipHash: text('ip_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('rob_comments_created').on(t.createdAt)],
)

/**
 * The mainnet dare: one row per network, written only from the owner's machine (`scripts/dare.ts`, over SSH), so it
 * can start, end or record the take-out without a deploy. The words here are shown only while QoreChain confirms the
 * account's second key is registered and isn't the one the words derive (`server/robme.ts`).
 */
export const robDare = pgTable('rob_dare', {
  network: text('network').primaryKey(),
  words: text('words').notNull(),
  qor1: text('qor1').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  takeoutTx: text('takeout_tx'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
