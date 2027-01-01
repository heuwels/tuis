import { useLocalSearchParams, useRouter } from 'expo-router'
import { ContactDetail } from '@/components/contacts/ContactDetail'
import { Screen } from '@/components/ui'

export default function ContactScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <ContactDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
