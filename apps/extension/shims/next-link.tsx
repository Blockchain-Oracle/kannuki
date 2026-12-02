import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { inApp, SITE } from '../src/routes'

/**
 * Next's <Link> for the extension: places inside the wallet move within this page; anything that lives on the site
 * (docs, the public wallet, the demo) opens there in a new tab.
 */
export default function Link({
  href,
  children,
  prefetch: _prefetch,
  replace: _replace,
  scroll: _scroll,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string
  children?: ReactNode
  prefetch?: boolean
  replace?: boolean
  scroll?: boolean
}) {
  if (inApp(href)) {
    return (
      <a href={`#${href}`} {...rest}>
        {children}
      </a>
    )
  }
  return (
    <a href={href.startsWith('/') ? `${SITE}${href}` : href} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  )
}
