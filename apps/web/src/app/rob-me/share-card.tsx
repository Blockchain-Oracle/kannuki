import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { formatAmount } from '@/lib/format'
import { qorPrice } from '@/server/price'
import { robState } from '@/server/robme'

/**
 * The card X, Telegram and Discord show for kannuki.xyz/rob-me: the time left as the hero, then the money, "12 words,
 * public" and the score, with the fixed end time (a shared card is cached long after it's drawn). Drawn per request
 * from the same guarded state as the page; it never shows the words themselves.
 */
export const CARD = { width: 1200, height: 630 }
export const CARD_ALT = 'Try to rob me: here are my 12 words, take the money'

const INK = '#0E1016'
const RED = '#FF7584'
const LIME = '#B9F302'
const MUTED = 'rgba(255,255,255,0.62)'

function utc(iso: string): string {
  const d = new Date(iso)
  const day = d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  return `${day}, ${time} UTC`
}

function Stat({
  label,
  big,
  small,
  color = '#fff',
}: {
  label: string
  big: string
  small: string
  color?: string
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        padding: '24px 30px',
        borderRadius: 28,
        background: 'rgba(255,255,255,0.07)',
        border: '1px solid rgba(255,255,255,0.10)',
      }}
    >
      <div style={{ fontSize: 24, color: MUTED }}>{label}</div>
      <div style={{ fontSize: 58, fontWeight: 600, letterSpacing: -2, marginTop: 4, color }}>{big}</div>
      <div style={{ fontSize: 22, color: MUTED, marginTop: 2 }}>{small}</div>
    </div>
  )
}

export async function renderShareCard(): Promise<ImageResponse> {
  const dir = join(process.cwd(), 'public')
  const [s, price, medium, semibold, qor] = await Promise.all([
    robState(false),
    qorPrice(),
    readFile(join(dir, 'fonts/Inter-Medium.ttf')),
    readFile(join(dir, 'fonts/Inter-SemiBold.ttf')),
    readFile(join(dir, 'tokens/qor.png')),
  ])
  const qorLogo = `data:image/png;base64,${qor.toString('base64')}`
  const m = s.mainnet
  const now = Date.now()

  // Starting soon: nothing to count yet, only what's coming.
  let chip = 'QoreChain Mainnet'
  let chipBg = 'rgba(255,255,255,0.12)'
  let hero = 'Starting soon.'
  let heroSub = 'A real wallet with its 12 words public'
  let money = { big: '~$100', small: 'in QOR' }
  let words = { big: 'Soon', small: 'the whole seed phrase' }
  let through = 0

  if (m.phase !== 'soon') {
    const uqor = m.balanceUqor ? BigInt(m.balanceUqor) : null
    const usd = uqor !== null && price && m.network === 'mainnet' ? (Number(uqor) / 1e6) * price.usd : null
    const qorText = uqor !== null ? formatAmount(uqor, 6, 0) : null
    money = {
      big: usd !== null ? `$${usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : (qorText ?? '—'),
      small: qorText ? `${qorText} QOR` : 'QOR',
    }
    words = { big: 'Public', small: 'the whole seed phrase' }
    // From the chain: has anything left the wallet during the dare?
    through = m.phase === 'taken' ? 1 : 0
    chip = m.network === 'mainnet' ? 'QoreChain Mainnet' : 'QoreChain Testnet'
    const left = Date.parse(m.endsAt) - now
    if (m.phase === 'taken') {
      hero = 'Someone took it.'
      heroSub = 'Their transaction is on the page'
    } else if (m.phase === 'over' || left <= 0) {
      hero = m.historyKnown ? 'Time’s up. Nobody took it.' : 'Time’s up.'
      heroSub = `Ended ${utc(m.endsAt)}`
    } else {
      chip = `LIVE · ${chip}`
      chipBg = '#CA3542'
      const h = Math.floor(left / 3600_000)
      const min = Math.floor((left % 3600_000) / 60_000)
      hero = `${h}h ${String(min).padStart(2, '0')}m left`
      heroSub = `to take it · ends ${utc(m.endsAt)}`
    }
  }

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '52px 60px',
        background: INK,
        backgroundImage: 'radial-gradient(circle at 100% 0%, rgba(255,117,132,0.30), transparent 55%)',
        color: '#fff',
        fontFamily: 'Inter',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4.5" y="3" width="3" height="18" rx="1.2" fill="#fff" />
            <rect x="16.5" y="3" width="3" height="18" rx="1.2" fill="#fff" />
            <rect x="2" y="9.5" width="20" height="4" rx="1.4" fill={LIME} />
          </svg>
          <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: 5, color: RED }}>TRY TO ROB ME</div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '10px 20px',
            borderRadius: 999,
            background: chipBg,
            fontSize: 24,
            fontWeight: 600,
          }}
        >
          {/* biome-ignore lint/performance/noImgElement: satori draws plain img */}
          <img
            src={qorLogo}
            width={28}
            height={28}
            style={{ borderRadius: 999, background: '#fff' }}
            alt=""
          />
          {chip}
        </div>
      </div>
      <div
        style={{
          marginTop: 40,
          fontSize: hero.length > 16 ? 84 : 124,
          fontWeight: 600,
          letterSpacing: hero.length > 16 ? -4 : -6,
          lineHeight: 1,
        }}
      >
        {hero}
      </div>
      <div style={{ marginTop: 14, fontSize: 28, color: MUTED }}>{heroSub}</div>
      <div style={{ display: 'flex', gap: 20, marginTop: 'auto' }}>
        <Stat label="In this wallet" big={money.big} small={money.small} />
        <Stat label="The 12 words" big={words.big} small={words.small} />
        <Stat
          label="Got through"
          big={String(through)}
          small={through === 0 ? 'nothing has left it' : 'someone moved it'}
          color={through === 0 ? LIME : RED}
        />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 20,
          fontSize: 24,
          color: MUTED,
        }}
      >
        <div>kannuki.xyz/rob-me</div>
        <div>Kannuki</div>
      </div>
    </div>,
    {
      ...CARD,
      fonts: [
        { name: 'Inter', data: medium, weight: 500, style: 'normal' },
        { name: 'Inter', data: semibold, weight: 600, style: 'normal' },
      ],
      headers: { 'cache-control': 'public, max-age=60' },
    },
  )
}
