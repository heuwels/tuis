import { useState } from 'react'
import { View } from 'react-native'
import { useAddMember, useDeletePerson, useSavePerson } from '@/api/settings'
import type { User } from '@/api/types'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, Divider, Field, IconButton, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { PERSON_COLOURS } from './logic'
import { ColourPicker, PersonBadge, SectionTitle, showError } from './shared'

/** Choose the person who uses this device. */
export function DevicePersonCard() {
  const c = useColors()
  const id = useIdentity()
  return (
    <Card>
      <Text variant="bodyStrong">Who uses this device?</Text>
      <Muted>Tuis shows your chores first and records who did each chore.</Muted>
      <View style={{ gap: space.xs }} role="radiogroup" aria-label="Who uses this device">
        {id.users.map((u) => {
          const selected = u.id === id.user?.id
          return (
            <Card key={u.id} onPress={() => id.chooseUser(u.id)} accessibilityLabel={u.name} style={{ paddingVertical: space.sm, backgroundColor: selected ? c.accentSoft : c.surface }}>
              <Row gap={space.md}>
                <PersonBadge name={u.name} color={u.color} size={32} />
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {u.name}
                </Text>
                {selected && <Text color={c.accent}>Selected</Text>}
              </Row>
            </Card>
          )
        })}
      </View>
    </Card>
  )
}

function PersonSheet({ open, person, onClose }: { open: boolean; person: User | null; onClose: () => void }) {
  const id = useIdentity()
  const save = useSavePerson()
  const household = id.household
  const addMember = useAddMember(household?.id ?? 0)
  const [name, setName] = useState(person?.name ?? '')
  const [color, setColor] = useState<string>(() => person?.color ?? PERSON_COLOURS[id.users.length % PERSON_COLOURS.length].hex)
  const [join, setJoin] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const busy = save.isPending || addMember.isPending

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Type a name.')
      return
    }
    setError(null)
    try {
      const result = await save.mutateAsync({ id: person?.id ?? null, name: trimmed, color })
      if (!person && join && household && 'id' in result) await addMember.mutateAsync({ userId: Number(result.id), role: 'member' })
      haptics.success()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot save this person.')
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={person ? `Edit ${person.name}` : 'Add a person'}
      footer={<Button label={person ? 'Save' : 'Add'} onPress={submit} busy={busy} testID="save-person" />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="For example, Jordan" autoFocus={!person} error={error} testID="person-name" onSubmitEditing={submit} returnKeyType="done" />
      <ColourPicker value={color} onChange={setColor} />
      {!person && household && (
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ flex: 1 }}>{`Add to ${household.name}`}</Text>
          <Chip label={join ? 'Yes' : 'No'} selected={join} onPress={() => setJoin(!join)} />
        </Row>
      )}
    </Sheet>
  )
}

/** The people of the server: add, edit, delete. */
export function PeopleSection() {
  const c = useColors()
  const id = useIdentity()
  const remove = useDeletePerson()
  const [editing, setEditing] = useState<User | 'new' | null>(null)

  const onDelete = async (person: User) => {
    const ok = await confirm(`Delete ${person.name}?`, `Tuis removes ${person.name} from the list of people. You cannot undo this.`, 'Delete')
    if (!ok) return
    try {
      await remove.mutateAsync(person.id)
      if (person.id === id.user?.id) id.chooseUser(null)
    } catch (e) {
      // With foreign keys on, the server refuses a person who is in a
      // household or who has chores.
      const blocked = e instanceof Error && /Failed to delete user/.test(e.message)
      showError(`Tuis cannot delete ${person.name}`, blocked ? new Error(`Remove ${person.name} from each household first. A person with chores or done chores stays in the history.`) : e)
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="People" body="Each person can have chores. Give each person a colour." action={<Button label="Add" icon="add" onPress={() => setEditing('new')} testID="add-person" />} />
      <DevicePersonCard />
      <Card style={{ gap: 0, paddingVertical: space.xs }}>
        {id.users.length === 0 && <Muted style={{ paddingVertical: space.md }}>No people yet. Add a person to give chores to.</Muted>}
        {id.users.map((u, i) => (
          <View key={u.id}>
            {i > 0 && <Divider />}
            <Row gap={space.md} style={{ paddingVertical: space.sm }}>
              <PersonBadge name={u.name} color={u.color} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{u.name}</Text>
                {u.id === id.user?.id && <Muted>Uses this device</Muted>}
              </View>
              <IconButton icon="create-outline" label={`Edit ${u.name}`} onPress={() => setEditing(u)} />
              <IconButton icon="trash-outline" label={`Delete ${u.name}`} color={c.error} onPress={() => onDelete(u)} />
            </Row>
          </View>
        ))}
      </Card>
      <PersonSheet key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id} open={editing !== null} person={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </View>
  )
}
