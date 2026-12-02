/**
 * The connector's stage: an app's own wallet list with Kannuki in it, and the window Kannuki opens when that app asks
 * for a transaction (a real capture of the extension's approval window).
 */
export function ConnectStage() {
  return (
    <div className="relative mx-auto flex w-full max-w-[640px] flex-col items-center gap-5 sm:block sm:h-[560px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-70 blur-2xl"
      />
      {/* What the app shows: its Connect list, filled by the wallets that announced themselves. */}
      <div className="w-full max-w-[340px] rounded-[32px] bg-background p-5 shadow-[0_24px_60px_rgb(14_16_22/0.12)] sm:absolute sm:top-10 sm:left-0 dark:ring-1 dark:ring-white/10">
        <p className="text-center text-[15px] font-semibold">Connect a wallet</p>
        <ul className="mt-4 space-y-2">
          <li className="flex items-center gap-3 rounded-2xl bg-surface p-3">
            {/* biome-ignore lint/performance/noImgElement: the extension's own icon */}
            <img src="/icon-128.png" alt="" width={40} height={40} className="size-10 rounded-xl" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Kannuki</span>
              <span className="block font-mono text-[11px] text-muted-foreground">xyz.kannuki</span>
            </span>
            <span className="shrink-0 rounded-full bg-success-muted px-2.5 py-1 text-[11px] font-bold tracking-wide text-success uppercase">
              Installed
            </span>
          </li>
          {[0, 1].map((i) => (
            <li key={i} aria-hidden="true" className="flex items-center gap-3 rounded-2xl p-3 opacity-60">
              <span className="size-10 rounded-xl bg-surface-2" />
              <span className="flex-1 space-y-1.5">
                <span className="block h-3 w-24 rounded-full bg-surface-2" />
                <span className="block h-2.5 w-16 rounded-full bg-surface" />
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-center text-xs text-muted-foreground">Found the way every wallet is found</p>
      </div>
      {/* What Kannuki shows: its own window, naming the site and each step. */}
      <div className="w-full max-w-[300px] overflow-hidden rounded-[28px] bg-background shadow-[0_24px_60px_rgb(14_16_22/0.16)] sm:absolute sm:top-0 sm:right-0 sm:rotate-[3deg] dark:ring-1 dark:ring-white/10">
        {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's approval window */}
        <img
          src="/docs/shots/ext-approve-tx-light.webp"
          alt=""
          loading="lazy"
          className="w-full dark:hidden"
        />
        {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's approval window */}
        <img
          src="/docs/shots/ext-approve-tx-dark.webp"
          alt=""
          loading="lazy"
          className="hidden w-full dark:block"
        />
      </div>
    </div>
  )
}
