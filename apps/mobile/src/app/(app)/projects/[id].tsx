import { useLocalSearchParams, useRouter } from 'expo-router'
import { ProjectDetail } from '@/components/projects/ProjectDetail'
import { Screen } from '@/components/ui'

export default function ProjectScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <ProjectDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
