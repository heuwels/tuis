import { useState } from 'react'
import { View } from 'react-native'
import { useAddMember, useCreateHousehold, useDeleteHousehold, useMembers, useRemoveMember, useRenameHousehold } from '@/api/settings'
import type { Household } from '@/api/types'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, ChipRow, Divider, ErrorState, Field, IconButton, Loading, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { PersonBadge, SectionTitle, showError } from './shared'

type Role = 'owner' | 'member'
const roleLabel = (role: string) => (role === 'owner' ? 'Owner' : 'Member')

/** Create a household (no household given) or rename one. */
export function HouseholdNameSheet({ open, household, onClose, onCreated }: { open: boolean; household: Household | null; onClose: () => void; onCreated?: (id: number) => void }) {
  const id = useIdentity()
  const create = useCreateHousehold()
  const rename = useRenameHousehold()
  const [name, setName] = useState(household?.name ?? '')
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Type a name.')
      return
    }
    if (!household && !id.user) {
      setError('Choose who uses this device first.')
      return
    }
    setError(null)
    try {
      if (household) await rename.mutateAsync({ id: household.id, name: trimmed })
      else {
        const result = await create.mutateAsync({ name: trimmed, userId: id.user!.id })
        onCreated?.(Number(result.id))
      }
      haptics.success()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot save the household.')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={household ? 'Rename the household' : 'New household'} footer={<Button label={household ? 'Save' : 'Add'} onPress={submit} busy={create.isPending || rename.isPending} testID="save-household" />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="For example, Beach house" autoFocus error={error} testID="household-name" onSubmitEditing={submit} returnKeyType="done" />
      {!household && <Muted>You become the owner of the new household. Then you can add other people.</Muted>}
    </Sheet>
  )
}

function AddMemberSheet({ open, household, memberIds, onClose }: { open: boolean; household: Household; memberIds: number[]; onClose: () => void }) {
  const c = useColors()
  const id = useIdentity()
  const add = useAddMember(household.id)
  const candidates = id.users.filter((u) => !memberIds.includes(u.id))
  const [userId, setUserId] = useState<number | null>(candidates[0]?.id ?? null)
  const [role, setRole] = useState<Role>('member')
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (userId === null) return
    setError(null)
    try {
      await add.mutateAsync({ userId, role })
      haptics.success()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot add this person.')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={`Add a person to ${household.name}`} footer={<Button label="Add" onPress={submit} busy={add.isPending} disabled={userId === null} testID="save-member" />}>
      {candidates.length === 0 ? (
        <Muted variant="body">Everyone is in this household. To add a new person, go to People.</Muted>
      ) : (
        <View style={{ gap: space.sm }}>
          <Text variant="label">Person</Text>
          <ChipRow>
            {candidates.map((u) => (
              <Chip key={u.id} label={u.name} selected={u.id === userId} onPress={() => setUserId(u.id)} color={u.color} />
            ))}
          </ChipRow>
          <Text variant="label">Role</Text>
          <ChipRow>
            <Chip label="Member" selected={role === 'member'} onPress={() => setRole('member')} />
            <Chip label="Owner" selected={role === 'owner'} onPress={() => setRole('owner')} />
          </ChipRow>
          <Muted>The server cannot change a role later. To change a role, remove the person and add the person again.</Muted>
        </View>
      )}
      {error ? <Text color={c.error} role="alert">{error}</Text> : null}
    </Sheet>
  )
}

function HouseholdCard({ household, onRename }: { household: Household; onRename: () => void }) {
  const c = useColors()
  const id = useIdentity()
  const members = useMembers(household.id)
  const remove = useRemoveMember(household.id)
  const del = useDeleteHousehold()
  const [adding, setAdding] = useState(false)
  const current = id.household?.id === household.id

  const onRemove = async (userId: number, name: string) => {
    const self = userId === id.user?.id
    const ok = await confirm(`Remove ${name}?`, self ? `You leave ${household.name}. You cannot see its chores after this.` : `${name} leaves ${household.name}.`, 'Remove')
    if (!ok) return
    try {
      await remove.mutateAsync(userId)
      if (self && current) id.chooseHousehold(null)
    } catch (e) {
      showError(`Tuis cannot remove ${name}`, e)
    }
  }

  const onDelete = async () => {
    const ok = await confirm(`Delete ${household.name}?`, 'Tuis deletes the household with its chores, chore history, contacts, vendors, appliances and quotes. You cannot undo this.', 'Delete')
    if (!ok) return
    try {
      await del.mutateAsync(household.id)
      if (current) id.chooseHousehold(null)
    } catch (e) {
      showError(`Tuis cannot delete ${household.name}`, e)
    }
  }

  return (
    <Card>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" role="heading" aria-level={3}>
            {household.name}
          </Text>
          {current ? <Text variant="small" color={c.accent}>You see this household now</Text> : null}
        </View>
        <IconButton icon="create-outline" label={`Rename ${household.name}`} onPress={onRename} />
        <IconButton icon="trash-outline" label={`Delete ${household.name}`} color={c.error} onPress={onDelete} />
      </Row>
      {!current && <Button label="Switch to this household" kind="secondary" icon="swap-horizontal" onPress={() => id.chooseHousehold(household.id)} />}
      <Divider />
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="label" color={c.muted}>
          PEOPLE
        </Text>
        <Button label="Add a person" kind="ghost" icon="person-add-outline" onPress={() => setAdding(true)} />
      </Row>
      {members.isPending ? (
        <Loading />
      ) : members.isError ? (
        <ErrorState error={members.error} onRetry={() => members.refetch()} />
      ) : (
        members.data.map((m) => (
          <Row key={m.id} gap={space.md}>
            <PersonBadge name={m.name} color={m.color} size={32} />
            <Text style={{ flex: 1 }}>{m.name}</Text>
            <Chip label={roleLabel(m.role)} />
            <IconButton icon="close-circle-outline" label={`Remove ${m.name} from ${household.name}`} color={c.muted} onPress={() => onRemove(m.id, m.name)} />
          </Row>
        ))
      )}
      {members.data && <AddMemberSheet key={adding ? 'open' : 'closed'} open={adding} household={household} memberIds={members.data.map((m) => m.id)} onClose={() => setAdding(false)} />}
    </Card>
  )
}

/** The households of the person who uses this device. */
export function HouseholdsSection() {
  const id = useIdentity()
  const [sheet, setSheet] = useState<Household | 'new' | null>(null)
  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Households" body="A household has its own chores, contacts, vendors, appliances and quotes. The shopping lists and recipes are for all households." action={<Button label="New" icon="add" onPress={() => setSheet('new')} disabled={!id.user} testID="new-household" />} />
      {id.households.length === 0 ? <Muted>You are not in a household.</Muted> : id.households.map((h) => <HouseholdCard key={h.id} household={h} onRename={() => setSheet(h)} />)}
      <HouseholdNameSheet
        key={sheet === null ? 'closed' : sheet === 'new' ? 'new' : sheet.id}
        open={sheet !== null}
        household={sheet === 'new' ? null : sheet}
        onClose={() => setSheet(null)}
        onCreated={(hid) => id.chooseHousehold(hid)}
      />
    </View>
  )
}
