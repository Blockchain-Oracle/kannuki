import 'server-only'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { serverEnv } from '../env'
import * as schema from './schema'

export type Database = NodePgDatabase<typeof schema>

type DbGlobals = { __kannukiPool?: Pool; __kannukiDb?: Database; __kannukiSchema?: Promise<void> }
const g = globalThis as unknown as DbGlobals

/** The tables, created if missing (idempotent; runs once per process before the first query). */
const DDL = `
create table if not exists starter_grants (
  id serial primary key, network text not null, address text not null, ip_hash text not null,
  tx_hash text, status text not null, created_at timestamptz not null default now());
create unique index if not exists starter_grants_net_addr on starter_grants (network, address);
create index if not exists starter_grants_ip on starter_grants (ip_hash);
create table if not exists rob_attempts (
  id serial primary key, network text not null, action text not null, codespace text, code integer,
  tx_hash text, ip_hash text not null, created_at timestamptz not null default now());
create index if not exists rob_attempts_created on rob_attempts (created_at);
create table if not exists rob_comments (
  id serial primary key, attempt_id integer not null, body text not null, ip_hash text not null,
  created_at timestamptz not null default now());
create index if not exists rob_comments_created on rob_comments (created_at);
create table if not exists rob_dare (
  network text primary key, words text not null, qor1 text not null, starts_at timestamptz not null,
  ends_at timestamptz not null, takeout_tx text, updated_at timestamptz not null default now());
create index if not exists rob_attempts_network on rob_attempts (network, created_at);
`

export function hasDatabase(): boolean {
  return Boolean(serverEnv().DATABASE_URL)
}

export async function db(): Promise<Database> {
  const url = serverEnv().DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  g.__kannukiPool ??= new Pool({ connectionString: url, max: 8, application_name: 'kannuki-web' })
  g.__kannukiSchema ??= g.__kannukiPool.query(DDL).then(() => undefined)
  await g.__kannukiSchema
  g.__kannukiDb ??= drizzle({ client: g.__kannukiPool, schema })
  return g.__kannukiDb
}
