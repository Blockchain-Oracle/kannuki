import type { TokenIdentity } from '@/lib/tokens'

/** A token's real logo, or a monogram when none exists anywhere. */
export function TokenIcon({ token, size = 40 }: { token: TokenIdentity; size?: number }) {
  if (token.logo) {
    return (
      // biome-ignore lint/performance/noImgElement: small local logos, no layout shift (fixed size)
      <img
        src={token.logo}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full bg-surface"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full bg-surface-2 font-semibold text-muted-foreground"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {token.symbol.slice(0, 2)}
    </span>
  )
}
