import { Check, ExternalLink, Fingerprint, KeyRound, X } from 'lucide-react'
import Link from 'next/link'
import { NETWORKS } from '@/lib/chain/network'
import { Lock } from '@/lib/wallet/lock-name'

/** A real payment signed with both keys on QoreChain testnet (from Kannuki's own checks). */
const ACCEPTED_TX = 'F6C56207C1FDA262BBFD5213079BDCFB16F4CDA5097A095038AE7DF467913FD6'

function KeyRow({
  Icon,
  name,
  what,
  ok,
  note,
}: {
  Icon: typeof KeyRound
  name: string
  what: React.ReactNode
  ok: boolean
  note: string
}) {
  return (
    <div className="flex items-center gap-2.5 py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{name}</span>
        <span className="block text-[15px] leading-snug font-medium">{what}</span>
      </span>
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${ok ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
      >
        {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />} {note}
      </span>
    </div>
  )
}

/**
 * The idea as one picture: the same payment signed by a thief who has the 12 words and by the owner. QoreChain checks
 * two signatures; only the owner has the second.
 */
export function TwoKeys() {
  return (
    <div className="relative grid gap-5 sm:grid-cols-2">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-10 -z-10 bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-60 blur-2xl"
      />
      <div className="rounded-[32px] bg-background p-5 shadow-[0_24px_60px_rgb(14_16_22/0.12)] dark:ring-1 dark:ring-white/10">
        <p className="text-sm font-medium text-muted-foreground">A thief with your 12 words</p>
        <div className="mt-2 divide-y">
          <KeyRow Icon={KeyRound} name="Key one" what="Your 12 words" ok note="Signed" />
          <KeyRow
            Icon={Fingerprint}
            name="Key two"
            what={
              <>
                Behind your <Lock noun />
              </>
            }
            ok={false}
            note="Missing"
          />
        </div>
        <div className="mt-3 rounded-2xl bg-error-muted p-4">
          <p className="text-[22px] leading-none font-semibold text-error">Refused</p>
          <p className="mt-1.5 text-sm text-muted-foreground">QoreChain says no. No block, no fee.</p>
        </div>
        <Link href="/rob-me" className="mt-4 inline-block text-sm font-semibold text-link">
          Try it on our public wallet →
        </Link>
      </div>
      <div className="rounded-[32px] bg-background p-5 shadow-[0_24px_60px_rgb(14_16_22/0.12)] dark:ring-1 dark:ring-white/10 sm:translate-y-8">
        <p className="text-sm font-medium text-muted-foreground">You</p>
        <div className="mt-2 divide-y">
          <KeyRow Icon={KeyRound} name="Key one" what="Your 12 words" ok note="Signed" />
          <KeyRow
            Icon={Fingerprint}
            name="Key two"
            what={
              <>
                Behind your <Lock noun />
              </>
            }
            ok
            note="Signed"
          />
        </div>
        <div className="mt-3 rounded-2xl bg-success-muted p-4">
          <p className="text-[22px] leading-none font-semibold text-success">Accepted</p>
          <p className="mt-1.5 text-sm text-muted-foreground">In a block about two seconds later.</p>
        </div>
        <a
          href={NETWORKS.testnet.explorerTx(ACCEPTED_TX)}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-link"
        >
          See a real one on the explorer <ExternalLink className="size-3.5" />
        </a>
      </div>
    </div>
  )
}
