import { useState } from 'react'
import { View } from 'react-native'
import { useProjectChores, type ChoresOutcome, type ProjectDetail } from '@/api/projects'
import { useMembers } from '@/api/settings'
import { DateField } from '@/components/appliances/shared'
import { Button, Checkbox, Chip, ChipRow, Muted, Row, Sheet, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { space, useColors } from '@/lib/theme'

/** Make a chore, due once, from each open step of a project. */
export function ChoresSheet({ project, open, onClose }: { project: ProjectDetail; open: boolean; onClose: () => void }) {
  const c = useColors()
  const make = useProjectChores(project.id)
  const members = useMembers(project.householdId)
  const [start, setStart] = useState(todayIso())
  const [spread, setSpread] = useState(true)
  const [assignedTo, setAssignedTo] = useState<number | null>(null)
  const [outcome, setOutcome] = useState<ChoresOutcome | null>(null)
  const open_ = project.steps.filter((s) => !s.done && !s.dropped && !s.removed)

  const go = () => make.mutate({ startDate: start, spread, assignedTo }, { onSuccess: setOutcome })

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Make chores from the steps"
      footer={outcome ? <Button label="Done" onPress={onClose} /> : <Button label={`Make ${open_.length} chores`} onPress={go} busy={make.isPending} disabled={open_.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(start)} testID="chores-make" />}>
      {outcome ? (
        <View style={{ gap: space.sm }} testID="chores-outcome">
          <Text variant="bodyStrong">{outcome.created.length === 1 ? 'Tuis made 1 chore.' : `Tuis made ${outcome.created.length} chores.`}</Text>
          {outcome.created.map((t) => (
            <Muted key={t.id}>{`${t.nextDue} · ${t.name}`}</Muted>
          ))}
          {outcome.skipped.length > 0 && <Muted>{`These have a chore already: ${outcome.skipped.join(', ')}.`}</Muted>}
          <Muted>{`Find them in Chores, in the area "${project.title}".`}</Muted>
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          <Muted>{`Each step that is not done becomes a chore that is due once. There are ${open_.length} open steps. A step with a chore already is skipped.`}</Muted>
          <DateField label="First chore on" value={start} onChange={setStart} testID="chores-start" />
          <Row>
            <Checkbox checked={spread} onPress={() => setSpread((s) => !s)} label="One step each day" />
            <Text onPress={() => setSpread((s) => !s)}>One step each day</Text>
          </Row>
          {members.data && members.data.length > 1 && (
            <View style={{ gap: space.xs }}>
              <Text variant="label" color={c.textSoft}>
                Who does them?
              </Text>
              <ChipRow>
                <Chip label="Anyone" selected={assignedTo === null} onPress={() => setAssignedTo(null)} />
                {members.data.map((m) => (
                  <Chip key={m.id} label={m.name} selected={assignedTo === m.id} onPress={() => setAssignedTo(m.id)} />
                ))}
              </ChipRow>
            </View>
          )}
          {make.error ? (
            <Muted role="alert" style={{ color: c.error }}>
              {make.error.message}
            </Muted>
          ) : null}
        </View>
      )}
    </Sheet>
  )
}
