import { EU, FR, GB, NG, TR, US } from 'country-flag-icons/react/1x1'
import type { Currency, Language } from '@/lib/prefs'

const BY_CURRENCY = { USD: US, NGN: NG, EUR: EU, GBP: GB, TRY: TR } as const
const BY_LANGUAGE = { en: GB, fr: FR, tr: TR, pcm: NG } as const

/** A country's (or the EU's) flag as a small round mark, the way token logos are shown. */
function Round({ Flag, size }: { Flag: typeof US; size: number }) {
  return (
    <span
      className="inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-black/10"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Flag className="size-full" />
    </span>
  )
}

export function CurrencyFlag({ code, size = 22 }: { code: Currency; size?: number }) {
  return <Round Flag={BY_CURRENCY[code]} size={size} />
}

export function LanguageFlag({ code, size = 20 }: { code: Language; size?: number }) {
  return <Round Flag={BY_LANGUAGE[code]} size={size} />
}
