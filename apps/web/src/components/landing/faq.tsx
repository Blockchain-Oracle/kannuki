'use client'

import { Plus } from 'lucide-react'
import { useState } from 'react'

/** The same answers as /docs/faq, one open at a time. */
const QA = [
  {
    q: 'What if someone gets my 12 words?',
    a: 'They can’t move anything. QoreChain asks for a second signature on every transaction, and that key was never in your words: it was made at random on your device and sits behind your Face ID or fingerprint.',
  },
  {
    q: 'What if I lose my phone or laptop?',
    a: 'Restore on a new device with the 12 words and the backup code you wrote on paper. One backup code covers every account.',
  },
  {
    q: 'Can Kannuki take my money?',
    a: 'No. Both keys stay in your browser. The server never holds them and can’t sign for you.',
  },
  {
    q: 'Is the second key quantum-safe?',
    a: 'It’s ML-DSA-87 (Dilithium-5), the post-quantum signature standard from NIST. What matters most today: it isn’t in your 12 words, so phishing the words doesn’t get it.',
  },
  {
    q: 'Which browsers and phones work?',
    a: 'Chrome with Google Password Manager, Safari with iCloud Keychain, iPhone and Android. Anywhere else, lock the key to that browser or keep it on your phone.',
  },
  {
    q: 'Why are swap, the vault and the allowance on testnet only?',
    a: 'QoreChain’s mainnet doesn’t run those modules yet. Send, receive and stake work on mainnet today.',
  },
]

export function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <ul className="space-y-3">
      {QA.map((item, i) => {
        const on = open === i
        return (
          <li key={item.q} className="rounded-[28px] bg-background dark:ring-1 dark:ring-white/10">
            <button
              type="button"
              aria-expanded={on}
              onClick={() => setOpen(on ? -1 : i)}
              className="flex w-full items-center gap-4 px-6 py-6 text-left text-[19px] font-medium tracking-tight"
            >
              <Plus
                className={`size-5 shrink-0 transition-transform duration-300 ${on ? 'rotate-45' : ''}`}
              />
              {item.q}
            </button>
            <div
              className={`grid transition-[grid-template-rows] duration-300 ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
            >
              <div className="overflow-hidden">
                <p className="px-6 pb-6 pl-[60px] text-[17px] leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
