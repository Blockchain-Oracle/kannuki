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
