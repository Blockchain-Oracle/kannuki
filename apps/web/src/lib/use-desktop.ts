'use client'

import { useSyncExternalStore } from 'react'

const QUERY = '(min-width: 1024px)'

/** Desktop shell (sidebar, top bar, right panel) from 1024 px; below that the phone shell (tabs, full pages). */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(QUERY)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
}
