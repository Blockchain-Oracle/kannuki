import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { LandingNav } from '@/components/landing/landing-nav'
import { ConnectDemo } from '@/features/connect/connect-demo'

export const metadata: Metadata = {
  title: 'Connect a site',
  description:
    'A live example of a website talking to Kannuki’s extension: connect, sign in with both keys, ask for a payment.',
}

const CODE = `const kannuki = window.kannuki

// 1. Ask for the address (the extension asks the person).
const account = await kannuki.request({ method: 'kannuki_connect' })

// 2. Sign in: both keys sign the same text.
const signed = await kannuki.request({
  method: 'kannuki_signMessage',
  params: { message: 'Sign in to example.org' },
})

// 3. Ask for a payment.
const paid = await kannuki.request({
  method: 'kannuki_send',
  params: { to: 'qor1…', amount: '0.01' },
})`

export default function Page() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[800px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="relative">
        <LandingNav />
      </div>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-6 pb-20 sm:px-8">
        <p className="text-[13px] font-semibold tracking-[0.2em] text-link uppercase">For sites</p>
        <h1 className="mt-4 max-w-3xl text-[40px] leading-[1.04] font-medium tracking-[-0.04em] sm:text-[60px]">
          Connect a site to Kannuki
        </h1>
        <p className="mt-4 max-w-2xl text-[19px] leading-relaxed text-muted-foreground">
          This page is a site like any other. It asks the extension for an address, a sign-in and a payment,
          and you approve each one in the extension’s own window.
        </p>
        <div className="mt-10">
          <ConnectDemo />
        </div>
        <section className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <pre className="overflow-x-auto rounded-[32px] bg-foreground p-6 font-mono text-[13px] leading-relaxed text-background sm:p-8">
            {CODE}
          </pre>
          <div className="rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10">
            <h2 className="text-[22px] leading-tight font-medium tracking-tight">
              What a site can and can’t do
            </h2>
            <ul className="mt-4 space-y-2.5 text-[15px] text-muted-foreground">
              <li>It sees an address only after you connect.</li>
              <li>Every signature and payment is asked for one at a time, with the site’s address shown.</li>
              <li>It never gets a key. A signed message can’t be reused on another site.</li>
            </ul>
            <Link
              href={'/docs/developers/connect' as Route}
              className="mt-6 inline-flex h-12 items-center rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground"
            >
              Read the reference
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
