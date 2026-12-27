import { View } from 'react-native'
import type { ProjectSummary } from '@/api/projects'
import { IconTile, ListCard, Pill } from '@/components/appliances/shared'
import { longDate } from '@/components/appliances/warranty'
import { money } from '@/components/quotes/money'
import { Muted, ProgressBar, Row, Text } from '@/components/ui'
import { statusLabel } from '@/lib/projects'
import { isOpen } from '@/lib/schedule'
import { space } from '@/lib/theme'
import { statusTone } from './ProjectDetail'

export function ProjectCard({ project, selected, waiting = 0, onPress }: { project: ProjectSummary; /** The number of open projects that must be done first. */ waiting?: number; selected?: boolean; onPress: () => void }) {
  const t = project.totals
  const facts = [
    t.total > 0 ? money(t.total) + (project.budget !== null ? ` of ${money(project.budget)}` : '') : project.budget !== null ? `Budget ${money(project.budget)}` : null,
    project.targetDate ? `by ${longDate(project.targetDate)}` : null,
    t.openQuestions > 0 ? `${t.openQuestions} to decide` : null,
  ].filter(Boolean)
  return (
    <ListCard onPress={onPress} selected={selected} label={project.title} testID={`project-card-${project.id}`}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="hammer-outline" />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {project.title}
          </Text>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            <Pill label={statusLabel(project.status)} tone={statusTone(project.status)} />
            {waiting > 0 && isOpen(project.status) && <Pill label={`Waiting for ${waiting} ${waiting === 1 ? 'project' : 'projects'}`} tone="quiet" icon="git-merge-outline" />}
          </Row>
          {facts.length > 0 && <Muted numberOfLines={1}>{facts.join(' · ')}</Muted>}
          {t.steps > 0 && <ProgressBar value={t.stepsDone / t.steps} />}
        </View>
      </Row>
    </ListCard>
  )
}
