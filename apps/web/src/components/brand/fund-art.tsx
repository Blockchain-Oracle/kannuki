/**
 * The empty-wallet illustration: a QOR coin held inside the gate, the bar (key two) across it in front. Drawn from the
 * product's own idea at the reference's illustration scale; the posts follow the text colour, the bar the success colour.
 */
export function FundArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 112" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="fund-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--success)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--success)" stopOpacity="0" />
        </radialGradient>
        <clipPath id="fund-coin">
          <circle cx="70" cy="48" r="27" />
        </clipPath>
      </defs>
      <ellipse cx="70" cy="102" rx="58" ry="9" fill="url(#fund-glow)" />
      <rect x="18" y="8" width="15" height="92" rx="5" className="fill-muted-foreground" />
      <rect x="107" y="8" width="15" height="92" rx="5" className="fill-muted-foreground" />
      <circle cx="70" cy="48" r="31" className="fill-background" />
      <circle cx="70" cy="48" r="29" fill="#fff" />
      <image href="/tokens/qor.png" x="43" y="21" width="54" height="54" clipPath="url(#fund-coin)" />
      <rect x="6" y="60" width="128" height="18" rx="6" className="fill-success" />
    </svg>
  )
}
