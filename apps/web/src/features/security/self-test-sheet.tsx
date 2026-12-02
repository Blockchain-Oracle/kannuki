'use client'

/**
 * Test your protection: the three attacks from "Try to rob me", against your own account, signed with your own 12
 * words (opened by Face ID, held in memory for the test only). The chain refuses each at its door: nothing lands, no fee.
 */
import { Check, ShieldX } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { restPost } from '@/lib/chain/rest'
import { PasskeyError } from '@/lib/keys/passkey'
import { openSecrets } from '@/lib/keys/session'
import { ATTACKS, type AttackId, signAttack } from '@/lib/robme/attacks'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

type Row = { id: AttackId; state: 'waiting' | 'running' | 'refused' | 'accepted' | 'error'; detail?: string }

export function SelfTestSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { wallet, account, net } = useWallet()
  const [rows, setRows] = useState<Row[]>(
    (Object.keys(ATTACKS) as AttackId[]).map((id) => ({ id, state: 'waiting' })),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    if (!wallet || !account) return
    setBusy(true)
    setError(null)
    try {
      const secrets = await openSecrets(wallet)
      for (const id of Object.keys(ATTACKS) as AttackId[]) {
        setRows((r) => r.map((x) => (x.id === id ? { ...x, state: 'running' } : x)))
        try {
          const { txBytes } = await signAttack(net, secrets.mnemonic, id, 1_000_000n, account.qor1, {
            index: account.index,
            qor1: account.qor1,
          })
          const res = await restPost<{ tx_response?: { code: number; codespace?: string } }>(
            net,
            '/cosmos/tx/v1beta1/txs',
            {
              tx_bytes: txBytes,
              mode: 'BROADCAST_MODE_SYNC',
            },
          )
          const code = res.tx_response?.code ?? -1
          const space = res.tx_response?.codespace ?? ''
          // Only the chain's second-key refusal (pqc 21) proves protection; any other refusal (no funds, a wrong
          // sequence) says nothing about it, so it isn't shown as a pass (Codex S15 review).
          const proved = space === 'pqc' && code === 21
          setRows((r) =>
            r.map((x) =>
              x.id === id
                ? {
                    ...x,
                    state: code === 0 ? 'accepted' : proved ? 'refused' : 'error',
                    detail: proved
                      ? `${space} ${code}`
                      : code === 0
                        ? `${space} ${code}`
                        : `${space} ${code}: refused for another reason, not the second-key check. Try again.`,
                  }
                : x,
            ),
          )
        } catch (e) {
          setRows((r) =>
            r.map((x) =>
              x.id === id ? { ...x, state: 'error', detail: e instanceof Error ? e.message : '' } : x,
            ),
          )
        }
      }
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed.'
          : 'The lock didn’t open.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader title="Test your protection" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <p className="text-[17px]">
          We sign three attacks with only your 12 words, the way a phisher would, and send them to QoreChain.
        </p>
        <ul className="mt-6 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-surface p-4">
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-full ${r.state === 'refused' ? 'bg-success-muted text-success' : r.state === 'accepted' ? 'bg-error-muted text-error' : 'bg-surface-2'}`}
              >
                {r.state === 'running' ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : r.state === 'refused' ? (
                  <Check className="size-4" />
                ) : r.state === 'accepted' ? (
                  <ShieldX className="size-4" />
                ) : null}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{ATTACKS[r.id].title}</span>
                <span className="block text-sm text-muted-foreground">
                  {r.state === 'refused'
                    ? `Refused by QoreChain (${r.detail})`
                    : r.state === 'accepted'
                      ? 'Accepted: your account is not protected'
                      : r.state === 'error'
                        ? (r.detail ?? 'Couldn’t send')
                        : ATTACKS[r.id].what}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="error">{error}</Notice>}
          <PrimaryButton busy={busy} onClick={run}>
            {withLock('Run the test')}
          </PrimaryButton>
        </div>
      </div>
    </>
  )
}
