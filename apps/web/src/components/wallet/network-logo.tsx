/**
 * QoreChain's own mark wherever the network is named (chips, receive rows, the QR's centre), as the reference shows a
 * network's logo instead of a dot or a word. Rounded square for networks, like the reference's address lists.
 */
export function NetworkLogo({
  size = 20,
  evm = false,
  className = '',
}: {
  size?: number
  evm?: boolean
  className?: string
}) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
      {/* biome-ignore lint/performance/noImgElement: tiny local logo at a fixed size */}
      <img src="/tokens/qor.png" alt="" width={size} height={size} className="rounded-[28%] bg-white" />
      {evm && (
        <span
          className="absolute -right-1 -bottom-1 rounded-[4px] border border-background bg-surface-2 px-[3px] font-semibold leading-tight text-foreground"
          style={{ fontSize: Math.max(7, size * 0.22) }}
        >
          EVM
        </span>
      )}
    </span>
  )
}
