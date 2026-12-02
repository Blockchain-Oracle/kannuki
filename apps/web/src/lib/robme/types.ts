import type { NetworkId } from '@/lib/chain/network'

/** What /api/rob and the rob-me page share (built in server/robme.ts). */
export type Stats = { total: number; today: number; through: number }
export type Feed = {
  attempts: { id: number; action: string; codespace: string | null; code: number | null; createdAt: string }[]
  comments: { id: number; attemptId: number; body: string; createdAt: string }[]
}

export type WalletView =
  | { ready: false }
  | {
      ready: true
      network: 'testnet'
      words: string
      qor1: string
      evm: string
      balanceUqor: string | null
      lastOutgoing: string | null
      stats: Stats
      feed?: Feed
    }

export type DareView =
  | { phase: 'soon'; network: NetworkId; startsAt: string | null }
  | {
      phase: 'live' | 'over' | 'taken'
      network: NetworkId
      words: string
      qor1: string
      evm: string
      startsAt: string
      endsAt: string
      balanceUqor: string | null
      /** The first successful transaction the account itself made during the dare: someone else signed with both keys. */
      takenTx: string | null
      /** The owner's own take-out after the end, once recorded. */
      takeoutTx: string | null
      /** False when the chain's history couldn't be read: the page then claims nothing about who moved what. */
      historyKnown: boolean
      stats: Stats
      feed?: Feed
    }

/** The testnet wallet stays at the top level (the landing page, sidebar and look-around mode read it there). */
export type RobState = WalletView & { now: number; mainnet: DareView }
