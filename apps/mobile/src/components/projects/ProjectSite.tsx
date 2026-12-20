import { Ionicons } from '@expo/vector-icons'
import { View } from 'react-native'
import { useApplyProjectSite, type ProjectDetail } from '@/api/projects'
import { useSite } from '@/api/sites'
import { longDate } from '@/components/appliances/warranty'
import { confirm } from '@/components/chores/ChoreSheets'
import { SiteDrawing } from '@/components/site/SiteDrawing'
import { Button, Card, Muted, Row, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'

/** The changes that a project makes to the site plan, drawn over the site. */
export function ProjectSite({ project }: { project: ProjectDetail }) {
  const c = useColors()
  const change = project.site!
  const site = useSite(change.siteId)
  const apply = useApplyProjectSite(project.id)
  const existing = new Set(site.data?.features.map((f) => f.key) ?? [])
  const name = (key: string) => site.data?.features.find((f) => f.key === key)?.name ?? key
  const moved = change.add.filter((f) => existing.has(f.key))
  const added = change.add.filter((f) => !existing.has(f.key))

  const onApply = async () => {
    if (await confirm('Put the changes into the site plan?', 'Do this when the work is done. Tuis keeps a copy of the site first, so you can undo it in the history of the site.', 'Put in')) apply.mutate()
  }

  if (change.appliedAt) {
    return (
      <View style={{ gap: space.md }}>
        <Card style={{ gap: space.xs }}>
          <Row>
            <Ionicons name="checkmark-circle" size={18} color={c.done} />
            <Text variant="bodyStrong">In the site plan</Text>
          </Row>
          <Muted>{`The changes went into the site plan on ${longDate(change.appliedAt.slice(0, 10))}.`}</Muted>
        </Card>
        <SiteDrawing siteId={change.siteId} label="The site plan now" />
      </View>
    )
  }

  return (
    <View style={{ gap: space.md }}>
      <Muted>Green shows what the project adds or moves. Orange shows what it takes away or moves from.</Muted>
      <SiteDrawing siteId={change.siteId} options={{ project: project.id }} label={`The site plan with the changes of ${project.title}`} />
      <View style={{ gap: space.xs }}>
        {added.map((f) => (
          <Text key={f.key}>{`New: ${f.name ?? f.key}`}</Text>
        ))}
        {moved.map((f) => (
          <Text key={f.key}>{`Moves or changes: ${f.name ?? name(f.key)}`}</Text>
        ))}
        {change.remove.map((k) => (
          <Text key={k}>{`Goes: ${name(k)}`}</Text>
        ))}
      </View>
      <Row>
        <Button label="The work is done: update the site plan" icon="checkmark-done-outline" kind="secondary" onPress={onApply} busy={apply.isPending} testID="project-apply-site" />
      </Row>
      {apply.error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {apply.error.message}
        </Muted>
      ) : null}
    </View>
  )
}
