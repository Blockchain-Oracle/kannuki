import type { Metadata } from 'next'
import { RobMe } from '@/features/robme/robme'

export const metadata: Metadata = {
  title: 'Try to rob me',
  description:
    'A funded wallet with its 12 words published. Take the money if you can: QoreChain itself refuses.',
}

export default function Page() {
  return <RobMe />
}
