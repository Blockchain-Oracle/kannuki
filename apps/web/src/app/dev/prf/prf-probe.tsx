'use client'

import { useState } from 'react'
import { newWalletSecrets, protectedAccount } from '@/lib/chain/account'
import { bankSend } from '@/lib/chain/msgs'
import { GAS, NETWORKS } from '@/lib/chain/network'
import { signTx } from '@/lib/chain/tx'
import { assertLock, createLock, PasskeyError } from '@/lib/keys/passkey'
import { kekFromPrf, newBrowserKek, newSalt, seal, unseal } from '@/lib/keys/seal'

type Line = { label: string; ok: boolean; detail: string }

export function PrfProbe() {
  const [lines, setLines] = useState<Line[]>([])
  const [busy, setBusy] = useState(false)
  const add = (l: Line) => setLines((prev) => [...prev, l])

  async function run() {
    setBusy(true)
    setLines([])
    const caps = await (
      PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> }
    )
      .getClientCapabilities?.()
      .catch(() => undefined)
    add({
      label: 'Browser says PRF',
      ok: Boolean(caps?.['extension:prf']),
      detail: caps ? String(caps['extension:prf'] ?? 'not reported') : 'no capability API',
    })
    const secrets = newWalletSecrets()
    try {
      const t0 = performance.now()
      const { credentialId, prf } = await createLock(`Kannuki lock check ${new Date().toLocaleTimeString()}`)
      add({ label: 'Make a lock', ok: true, detail: `${Math.round(performance.now() - t0)} ms` })
      const salt = newSalt()
      const sealed = await seal(secrets, await kekFromPrf(prf, salt), {
        v: 1,
        kind: 'passkey',
        credentialId,
        salt,
        info: 'kannuki/seal/v1',
      })
      const prf2 = await assertLock(credentialId)
      const opened = await unseal(sealed, await kekFromPrf(prf2, salt))
      add({
        label: 'Seal, then open with Face ID',
        ok: opened.mnemonic === secrets.mnemonic,
        detail: 'same words back',
      })
    } catch (e) {
      const kind = e instanceof PasskeyError ? e.kind : 'failed'
      add({
        label: 'Face ID lock',
        ok: false,
        detail: kind === 'no-prf' ? 'this passkey has no PRF here (use phone or browser lock)' : kind,
      })
      const key = await newBrowserKek()
      const sealed = await seal(secrets, key, { v: 1, kind: 'browser', info: 'kannuki/seal/v1' })
      const opened = await unseal(sealed, key)
      add({
        label: 'Lock to this browser (fallback)',
        ok: opened.mnemonic === secrets.mnemonic,
        detail: 'works',
      })
    }
    const t1 = performance.now()
    const account = await protectedAccount(secrets)
    add({
      label: 'Make account keys (ML-DSA-87)',
      ok: true,
      detail: `${Math.round(performance.now() - t1)} ms`,
    })
    const payment = [bankSend(account.cosmos, account.cosmos, [{ denom: 'uqor', amount: '1' }])]
    const t2 = performance.now()
    await signTx(
      NETWORKS.testnet,
      account,
      payment,
      { accountNumber: 0n, sequence: 0n },
      { gas: GAS.bankSend },
    )
    add({
      label: 'First signature (asks the chain its format once)',
      ok: true,
      detail: `${Math.round(performance.now() - t2)} ms`,
    })
    const t3 = performance.now()
    await signTx(
      NETWORKS.testnet,
      account,
      payment,
      { accountNumber: 0n, sequence: 1n },
      { gas: GAS.bankSend },
    )
    add({
      label: 'Sign one payment with both keys',
      ok: true,
      detail: `${Math.round(performance.now() - t3)} ms`,
    })
    setBusy(false)
  }

  return (
    <section className="mt-6">
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {busy ? 'Checking…' : 'Run the check'}
      </button>
      <ul className="mt-6 divide-y divide-neutral-200 dark:divide-neutral-800">
        {lines.map((l) => (
          <li key={l.label} className="flex items-center justify-between py-3 text-sm">
            <span>
              <span className={l.ok ? 'text-emerald-600' : 'text-amber-600'}>{l.ok ? '✓' : '!'}</span>{' '}
              {l.label}
            </span>
            <span className="text-neutral-500">{l.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
