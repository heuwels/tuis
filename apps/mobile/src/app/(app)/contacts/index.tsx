import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useContacts } from '@/api/contacts'
import { SearchField, SplitView } from '@/components/appliances/shared'
import { ContactCard } from '@/components/contacts/ContactCard'
import { ContactDetail } from '@/components/contacts/ContactDetail'
import { ContactFormSheet } from '@/components/contacts/ContactForm'
import { ExportSheet } from '@/components/contacts/ExportSheet'
import { countText, matchesContact } from '@/components/contacts/logic'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen } from '@/components/ui'
import { KEEP_MAIN } from '@/lib/nav'
import { space, useLayoutClass } from '@/lib/theme'

export default function ContactsScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const contacts = useContacts()
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [sheet, setSheet] = useState<'new' | 'export' | null>(null)

  const all = useMemo(() => contacts.data ?? [], [contacts.data])
  const groups = useMemo(() => Array.from(new Set(all.map((x) => x.group).filter((x): x is string => !!x))).sort(), [all])
  const list = all.filter((x) => (!group || x.group === group) && matchesContact(x, search))

  const split = layout === 'expanded'
  const selected = picked && list.some((x) => x.id === picked) ? picked : split ? (list[0]?.id ?? null) : null
  const open = (id: number) => (split ? setPicked(id) : router.push(`/contacts/${id}` as Href, KEEP_MAIN))
  const filtered = !!search.trim() || !!group

  const listView = (
    <>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search contacts" />
        <Button label="New" icon="add" onPress={() => setSheet('new')} testID="new-contact" />
      </Row>
      {groups.length > 0 && (
        <ChipRow>
          <Chip label="All" selected={!group} onPress={() => setGroup(null)} />
          {groups.map((g) => (
            <Chip key={g} label={g} selected={group === g} onPress={() => setGroup(group === g ? null : g)} />
          ))}
        </ChipRow>
      )}
      {contacts.isPending ? (
        <Loading />
      ) : contacts.isError ? (
        <ErrorState error={contacts.error} onRetry={() => contacts.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={filtered ? 'No contacts match' : 'No contacts yet'}
          body={filtered ? 'Change the search or the group.' : 'Add the people and places that your household needs to reach.'}
          action={filtered ? undefined : <Button label="Add a contact" icon="add" onPress={() => setSheet('new')} />}
        />
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <Muted>{countText(list.length)}</Muted>
            <Button label="Export" kind="ghost" icon="share-outline" onPress={() => setSheet('export')} testID="export-contacts" />
          </Row>
          <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
            {list.map((x) => (
              <View key={x.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
                <ContactCard contact={x} selected={split && x.id === selected} onPress={() => open(x.id)} />
              </View>
            ))}
          </View>
        </>
      )}
    </>
  )

  const sheets = (
    <>
      <ContactFormSheet key={sheet === 'new' ? 'new' : 'closed'} open={sheet === 'new'} onClose={() => setSheet(null)} onSaved={open} />
      <ExportSheet key={sheet === 'export' ? 'export' : 'closed-export'} open={sheet === 'export'} onClose={() => setSheet(null)} contacts={all} startGroup={group} />
    </>
  )

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={contacts.isRefetching} onRefresh={() => contacts.refetch()}>
        {listView}
        {sheets}
      </Screen>
    )
  }
  return (
    <SplitView
      list={listView}
      refreshing={contacts.isRefetching}
      onRefresh={() => contacts.refetch()}
      detail={selected ? <ContactDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose a contact.</Muted>}>
      {sheets}
    </SplitView>
  )
}
