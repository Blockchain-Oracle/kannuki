'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'

/** Light or dark, in the public pages' header (the wallet has the same choice in Settings). */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      aria-label="Switch between light and dark"
      title="Light or dark"
      className={`grid shrink-0 place-items-center ${className}`}
    >
      {/* The icon is where the switch goes: the moon in light, the sun in dark (same as the phone menu). */}
      <Moon className="size-[18px] dark:hidden" />
      <Sun className="hidden size-[18px] dark:block" />
    </button>
  )
}
