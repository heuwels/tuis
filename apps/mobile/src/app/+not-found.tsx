import { Link } from 'expo-router'
import { EmptyState, Screen } from '@/components/ui'

export default function NotFound() {
  return (
    <Screen>
      <EmptyState icon="help-circle-outline" title="This page does not exist" action={<Link href="/">Go to Home</Link>} />
    </Screen>
  )
}
