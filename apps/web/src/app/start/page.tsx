import type { Metadata } from 'next'
import { StartFlow } from '@/features/start/start-flow'

export const metadata: Metadata = { title: 'Create your wallet' }

export default function Page() {
  return <StartFlow />
}
