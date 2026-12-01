import type { Metadata } from 'next'
import { Approve } from '@/features/approve/approve'

export const metadata: Metadata = { title: 'Kannuki · Phone approval', robots: { index: false } }

export default function ApprovePage() {
  return <Approve />
}
