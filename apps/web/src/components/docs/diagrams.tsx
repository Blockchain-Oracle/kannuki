import {
  ArrowDown,
  ArrowRight,
  Check,
  Fingerprint,
  KeyRound,
  type LucideIcon,
  MonitorSmartphone,
  Server,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * The docs' diagrams, drawn with the app's own tokens so they follow light and dark. Each one is a picture of
 * something the code does; the page beside it names the files.
 */

const BOX = 'rounded-2xl border bg-background p-4'

function Arrow({ label }: { label?: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-1 text-muted-foreground">
      {label && <span className="max-w-[120px] text-center text-[11px] leading-tight">{label}</span>}
      <ArrowRight className="hidden size-5 md:block" />
      <ArrowDown className="size-5 md:hidden" />
    </div>
  )
}

function Figure({ caption, children }: { caption?: string; children: ReactNode }) {
  return (
    <figure className="not-prose my-8 rounded-[28px] bg-surface p-4 sm:p-6">
      {children}
      {caption && (
        <figcaption className="mt-4 text-center text-sm text-muted-foreground">{caption}</figcaption>
      )}
    </figure>
  )
}

function KeyChip({
  Icon,
  name,
  what,
  ok,
  note,
}: {
  Icon: LucideIcon
  name: string
  what: string
  ok: boolean
  note: string
}) {
  return (
    <div className={`${BOX} flex items-center gap-3`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{name}</span>
        <span className="block text-sm font-semibold">{what}</span>
      </span>
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${ok ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
      >
        {ok ? <Check className="size-3" /> : <X className="size-3" />} {note}
      </span>
    </div>
  )
}

function Lane({
  who,
  second,
  result,
}: {
  who: string
  second: { ok: boolean; note: string; what: string }
  result: { ok: boolean; title: string; line: string }
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{who}</p>
      <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        <div className="flex-1 space-y-2">
          <KeyChip Icon={KeyRound} name="Key one" what="The 12 words" ok note="Signed" />
          <KeyChip Icon={Fingerprint} name="Key two" what={second.what} ok={second.ok} note={second.note} />
        </div>
        <Arrow />
        <div className={`${BOX} md:w-[190px]`}>
          <p className="text-xs text-muted-foreground">QoreChain</p>
          <p className="text-sm font-semibold">
            Checks both signatures against the account’s registered keys
          </p>
        </div>
        <Arrow />
        <div className={`rounded-2xl p-4 md:w-[190px] ${result.ok ? 'bg-success-muted' : 'bg-error-muted'}`}>
          <p className={`text-lg leading-none font-semibold ${result.ok ? 'text-success' : 'text-error'}`}>
            {result.title}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">{result.line}</p>
        </div>
      </div>
    </div>
  )
}

/** The whole idea: the same payment from the owner and from a thief who has the 12 words. */
export function TwoKeysDiagram() {
  return (
    <Figure caption="QoreChain refuses the second lane at CheckTx (pqc 21): nothing reaches a block and no fee is paid.">
      <div className="space-y-6">
        <Lane
          who="You"
          second={{ ok: true, note: 'Signed', what: 'Behind your Face ID' }}
          result={{ ok: true, title: 'Accepted', line: 'In a block about two seconds later.' }}
        />
        <div className="border-t" />
        <Lane
          who="A thief with your 12 words"
          second={{ ok: false, note: 'Wrong key', what: 'A key made from the words' }}
          result={{ ok: false, title: 'Refused', line: 'pqc 21. No block, no fee.' }}
        />
      </div>
    </Figure>
  )
}

const WHERE: Record<string, string> = {
  device: 'bg-link-muted text-link',
  chain: 'bg-success-muted text-success',
  phone: 'bg-warning-muted text-warning',
  server: 'bg-surface-2 text-muted-foreground',
}
const WHERE_LABEL: Record<string, string> = {
  device: 'Your device',
  chain: 'QoreChain',
  phone: 'Your phone',
  server: 'Kannuki’s server',
}

export interface FlowStep {
  title: string
  line: string
  where?: 'device' | 'chain' | 'phone' | 'server'
}

/** A sequence of steps, each tagged with where it happens. Across on a wide screen, down on a phone. */
export function Flow({ steps, caption }: { steps: FlowStep[]; caption?: string }) {
  return (
    <Figure caption={caption}>
      <ol className="flex flex-col items-stretch gap-3 md:flex-row">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-1 flex-col items-stretch gap-3 md:flex-row md:items-center">
            <div className={`${BOX} flex-1 md:h-full`}>
              <div className="flex items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-foreground text-xs font-bold text-background">
                  {i + 1}
                </span>
                {s.where && (
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${WHERE[s.where]}`}>
                    {WHERE_LABEL[s.where]}
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm font-semibold">{s.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{s.line}</p>
            </div>
            {i < steps.length - 1 && <Arrow />}
          </li>
        ))}
      </ol>
    </Figure>
  )
}

function Column({
  Icon,
  title,
  note,
  items,
}: {
  Icon: LucideIcon
  title: string
  note: string
  items: [string, string][]
}) {
  return (
    <div className={`${BOX} flex-1`}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span className="grid size-8 place-items-center rounded-full bg-surface">
          <Icon className="size-4" />
        </span>
        {title}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
      <ul className="mt-3 space-y-1.5">
        {items.map(([name, line]) => (
          <li key={name} className="rounded-xl bg-surface px-3 py-2">
            <span className="block text-[13px] font-semibold">{name}</span>
            <span className="block text-xs text-muted-foreground">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Where everything runs: keys and signing in the browser, a small server that can't move money, and the chain. */
export function ArchitectureDiagram() {
  return (
    <Figure caption="Both keys stay in the browser. The server never sees them and holds no user funds.">
      <div className="flex flex-col items-stretch gap-3 md:flex-row">
        <Column
          Icon={MonitorSmartphone}
          title="Your browser"
          note="Web app or extension. Keys never leave it."
          items={[
            ['Wallet screens', 'Home, Send, Swap, Earn, Security'],
            ['Signing', 'Both signatures, made here'],
            ['Sealed store', 'IndexedDB, opened by your passkey'],
          ]}
        />
        <Arrow label="signed transactions, reads" />
        <Column
          Icon={KeyRound}
          title="QoreChain"
          note="Checks two signatures on every transaction."
          items={[
            ['Native side', 'Send, swap, stake, register key two'],
            ['EVM side', 'Savings vault and its factory'],
            ['Precompiles', 'pqcVerify, pqcKeyStatus'],
          ]}
        />
        <Arrow label="starter funds, relayed allowance payments" />
        <Column
          Icon={Server}
          title="Kannuki’s server"
          note="Small routes. None can move your money."
          items={[
            ['Starter funds', 'Test QOR from Kannuki’s own account'],
            ['Allowance relay', 'Broadcasts what your browser key signed'],
            ['Pairing mailbox', 'Laptop ↔ phone, ciphertext only'],
            ['Ask and price', 'Parsing a request, the QOR price'],
          ]}
        />
      </div>
    </Figure>
  )
}
