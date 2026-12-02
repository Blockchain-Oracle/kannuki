'use client'

/** The root layout itself failed: a self-contained page (no app styles or providers are available here). */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#131416',
          color: '#fff',
          fontFamily: 'system-ui, sans-serif',
          textAlign: 'center',
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 32, margin: 0 }}>Kannuki couldn’t load</h1>
          <p style={{ color: '#9b9b9b', marginTop: 12 }}>
            Your keys are still sealed in this browser and your money is still on QoreChain.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 24,
              height: 52,
              width: '100%',
              borderRadius: 999,
              border: 0,
              background: '#fff',
              color: '#131416',
              fontSize: 17,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  )
}
