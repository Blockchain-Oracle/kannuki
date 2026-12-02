import { BrandMark } from '@/components/brand/brand-mark'

/**
 * A real capture of the product in the docs. Every shot exists in light and dark (public/docs/shots/<name>-light.webp
 * and -dark.webp) and the page shows the one that matches the reader's theme.
 */
export function Shot({
  name,
  alt,
  caption,
  phone,
}: {
  name: string
  alt: string
  caption?: string
  phone?: boolean
}) {
  const cls = `w-full rounded-[20px] border ${phone ? 'max-w-[320px]' : ''}`
  return (
    <figure className="not-prose my-8">
      <div className={`rounded-[28px] bg-surface p-3 sm:p-5 ${phone ? 'flex justify-center' : ''}`}>
        {/* biome-ignore lint/performance/noImgElement: static captures served from /public */}
        <img src={`/docs/shots/${name}-light.webp`} alt={alt} className={`${cls} dark:hidden`} />
        {/* biome-ignore lint/performance/noImgElement: static captures served from /public */}
        <img
          src={`/docs/shots/${name}-dark.webp`}
          alt=""
          aria-hidden="true"
          className={`${cls} hidden dark:block`}
        />
      </div>
      {caption && (
        <figcaption className="mt-3 text-center text-sm text-muted-foreground">{caption}</figcaption>
      )}
    </figure>
  )
}

/** Two or three phone captures side by side. */
export function Shots({ children }: { children: React.ReactNode }) {
  return <div className="not-prose my-8 grid gap-4 sm:grid-cols-2 [&>figure]:my-0">{children}</div>
}

/** A short recording served from the site, with a real frame as its cover. */
export function Clip({ src, poster, caption }: { src: string; poster: string; caption?: string }) {
  return (
    <figure className="not-prose my-8">
      <div className="rounded-[28px] bg-surface p-3 sm:p-5">
        {/* biome-ignore lint/a11y/useMediaCaption: the captions are burned into the picture */}
        <video controls preload="none" poster={poster} src={src} className="w-full rounded-[20px] border" />
      </div>
      {caption && (
        <figcaption className="mt-3 text-center text-sm text-muted-foreground">{caption}</figcaption>
      )}
    </figure>
  )
}

/** The extension's download, as the page's main action. */
export function ExtensionDownload() {
  return (
    <div className="not-prose my-6 flex flex-wrap items-center gap-3">
      <a
        href="/downloads/kannuki-extension.zip"
        download
        className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
      >
        <BrandMark name="chrome" className="size-4" /> Download for Chrome
      </a>
      <span className="text-sm text-muted-foreground">A 1.9 MB zip. Also works in Brave, Edge and Arc.</span>
    </div>
  )
}

/** The Android app's download, as the page's main action. */
export function AndroidDownload() {
  return (
    <div className="not-prose my-6 flex flex-wrap items-center gap-3">
      <a
        href="/downloads/kannuki.apk"
        download
        className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
      >
        <BrandMark name="android" className="size-4" /> Download for Android
      </a>
      <span className="text-sm text-muted-foreground">A 1 MB APK, for Android 7 and newer.</span>
    </div>
  )
}
