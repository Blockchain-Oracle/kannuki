/**
 * The mainnet dare on /rob-me, switched from this machine (no deploy; production can stay frozen).
 *
 *   pnpm tsx scripts/dare.ts check <dare.env>                        what the chain says about the wallet (writes nothing)
 *   pnpm tsx scripts/dare.ts set <dare.env> [--start now|ISO] [--hours 72]   store it; refused unless key two is registered
 *   pnpm tsx scripts/dare.ts takeout <txhash>                        record the owner's own take-out after the end
 *   pnpm tsx scripts/dare.ts end [now|ISO]                           move the end time
 *   pnpm tsx scripts/dare.ts show                                    the stored row, without the words
 *   pnpm tsx scripts/dare.ts clear                                   remove it (the page goes back to "starting soon")
 *
 * <dare.env> holds one line, DARE_WORDS="twelve words …" (keep it in ~/.secrets/kannuki/, mode 600; never in git).
 * Writes go to production's Postgres through `ssh agari-box docker exec … psql` (DARE_SSH / DARE_PG override them;
 * DARE_TARGET=local writes to the local dev container instead). `--net testnet` points everything at testnet, for a
 * local walk with ROBME_DARE_NET=testnet. Prints addresses and states only, never the words.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { seedOnlyAccount } from '../src/lib/chain/account'
import { NETWORKS, type NetworkId } from '../src/lib/chain/network'
import { restGet } from '../src/lib/chain/rest'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const network: NetworkId = flag('--net') === 'testnet' ? 'testnet' : 'mainnet'
const net = NETWORKS[network]
const [cmd, arg] = args

function sql(statement: string): string {
  const ddl = `create table if not exists rob_dare (
  network text primary key, words text not null, qor1 text not null, starts_at timestamptz not null,
  ends_at timestamptz not null, takeout_tx text, updated_at timestamptz not null default now());`
  const input = `\\set ON_ERROR_STOP on\nset client_min_messages = warning;\n${ddl}\n${statement}\n`
  const psql = ['psql', '-X', '-q', '-t', '-A', '-U', 'kannuki', '-d', 'kannuki']
  if (process.env.DARE_TARGET === 'local')
    return execFileSync('docker', ['exec', '-i', 'kannuki-robme-dev', ...psql], { input })
      .toString()
      .trim()
  const container = process.env.DARE_PG ?? 'dnb2pw5ddk76ffsd9jum8hpq'
  return execFileSync(
    'ssh',
    [process.env.DARE_SSH ?? 'agari-box', `docker exec -i ${container} ${psql.join(' ')}`],
    {
      input,
    },
  )
    .toString()
    .trim()
}

function readWords(file: string): string {
  const line = readFileSync(file, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('DARE_WORDS='))
  const words = (line?.slice('DARE_WORDS='.length) ?? '')
    .replace(/^["']|["']$/g, '')
    .trim()
    .toLowerCase()
  if (!/^[a-z]+( [a-z]+){11}$|^[a-z]+( [a-z]+){23}$/.test(words))
    throw new Error(`${file}: DARE_WORDS must be 12 or 24 lowercase words separated by single spaces`)
  return words
}

async function inspect(words: string) {
  const a = await seedOnlyAccount(words)
  const [pqc, bal] = await Promise.all([
    restGet<{ found?: boolean; account?: { public_key?: string } | null }>(
      net,
      `/qorechain/pqc/v1/account/${a.cosmos}`,
    ),
    restGet<{ balances: { denom: string; amount: string }[] }>(
      net,
      `/cosmos/bank/v1beta1/balances/${a.cosmos}`,
    ),
  ])
  const key = pqc.found === true && pqc.account?.public_key ? pqc.account.public_key : null
  const wordsKey = Buffer.from(a.pqc.publicKey).toString('base64')
  const uqor = BigInt(bal.balances.find((b) => b.denom === 'uqor')?.amount ?? '0')
  return {
    network,
    qor1: a.cosmos,
    evm: a.evm,
    balanceQor: Number(uqor) / 1e6,
    keyTwo:
      key === null
        ? 'NOT REGISTERED'
        : key === wordsKey
          ? 'REGISTERED BUT DERIVED FROM THE WORDS'
          : 'registered',
    safe: key !== null && key !== wordsKey,
  }
}

if (cmd === 'check') {
  console.log(JSON.stringify(await inspect(readWords(arg)), null, 2))
} else if (cmd === 'set') {
  const words = readWords(arg)
  const state = await inspect(words)
  console.log(JSON.stringify(state, null, 2))
  if (!state.safe) {
    console.error(
      'Refused: key two must be registered on the chain (and not from the words) before the words go up.',
    )
    process.exit(1)
  }
  const startArg = flag('--start') ?? 'now'
  const start = startArg === 'now' ? new Date() : new Date(startArg)
  const hours = Number(flag('--hours') ?? 72)
  if (Number.isNaN(start.getTime()) || !(hours > 0 && hours <= 24 * 14))
    throw new Error('bad --start or --hours')
  const end = new Date(start.getTime() + hours * 3600_000)
  sql(`insert into rob_dare (network, words, qor1, starts_at, ends_at, takeout_tx, updated_at)
values ('${network}', '${words}', '${state.qor1}', '${start.toISOString()}', '${end.toISOString()}', null, now())
on conflict (network) do update set words = excluded.words, qor1 = excluded.qor1, starts_at = excluded.starts_at,
  ends_at = excluded.ends_at, takeout_tx = null, updated_at = now();`)
  console.log(`Stored. Starts ${start.toISOString()}, ends ${end.toISOString()} (${hours} h).`)
} else if (cmd === 'takeout') {
  if (!/^[0-9A-Fa-f]{64}$/.test(arg ?? '')) throw new Error('takeout needs a 64-character tx hash')
  console.log(
    sql(
      `update rob_dare set takeout_tx = '${arg.toUpperCase()}', updated_at = now() where network = '${network}' returning qor1;`,
    ) || 'No dare stored.',
  )
} else if (cmd === 'end') {
  const at = !arg || arg === 'now' ? new Date() : new Date(arg)
  if (Number.isNaN(at.getTime())) throw new Error('bad end time')
  console.log(
    sql(
      `update rob_dare set ends_at = '${at.toISOString()}', updated_at = now() where network = '${network}' returning ends_at;`,
    ) || 'No dare stored.',
  )
} else if (cmd === 'show') {
  console.log(
    sql(
      `select qor1, starts_at, ends_at, coalesce(takeout_tx, '-') from rob_dare where network = '${network}';`,
    ) || 'No dare stored.',
  )
} else if (cmd === 'clear') {
  sql(`delete from rob_dare where network = '${network}';`)
  console.log('Cleared.')
} else {
  console.log('Usage: check|set|takeout|end|show|clear (see the comment at the top of scripts/dare.ts)')
}
