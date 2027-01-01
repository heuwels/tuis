import { useState } from 'react'
import { Platform, View } from 'react-native'
import { useExportContacts, type Contact } from '@/api/contacts'
import { Button, Chip, Muted, Row, Sheet, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { contactName, type PhoneBook } from '@/lib/vcard'
import { countText } from './logic'

const HELP: Record<PhoneBook, string> = {
  ios: 'On your iPhone, choose to add the contacts when the file opens.',
  android: 'On your Android phone, open the downloaded file and choose where to save the contacts.',
}

/** Export one contact, or everyone with a choice of group. Remount it with a new key to reset it. */
export function ExportSheet({ open, onClose, contact, contacts = [], startGroup = null }: { open: boolean; onClose: () => void; contact?: Contact; contacts?: Contact[]; startGroup?: string | null }) {
  const c = useColors()
  const run = useExportContacts()
  const [group, setGroup] = useState(startGroup)
  const [done, setDone] = useState<PhoneBook | null>(null)
  const groups = Array.from(new Set(contacts.map((x) => x.group).filter((x): x is string => !!x))).sort()
  const count = contact ? 1 : contacts.filter((x) => !group || x.group === group).length

  const go = (book: PhoneBook) => {
    setDone(null)
    run.mutate({ book, choice: contact ? { id: contact.id } : { group: group ?? undefined } }, { onSuccess: () => setDone(book) })
  }
  const button = (book: PhoneBook) => (
    <Button
      key={book}
      label={book === 'ios' ? 'Export to iOS' : 'Export to Android'}
      icon={book === 'ios' ? 'logo-apple' : 'logo-android'}
      onPress={() => go(book)}
      busy={run.isPending && run.variables?.book === book}
      disabled={run.isPending}
      testID={`export-${book}`}
    />
  )

  return (
    <Sheet open={open} onClose={onClose} title={contact ? `Export ${contactName(contact)}` : 'Export contacts'}>
      {!contact && groups.length > 0 ? (
        <View style={{ gap: space.xs }} role="group" aria-label="Contacts to export">
          <Text variant="label" color={c.textSoft}>
            Contacts to export
          </Text>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label="Everyone" selected={!group} onPress={() => setGroup(null)} />
            {groups.map((g) => (
              <Chip key={g} label={g} selected={group === g} onPress={() => setGroup(g)} />
            ))}
          </Row>
        </View>
      ) : null}
      {contact ? null : <Text testID="export-count">{countText(count)}</Text>}
      <View style={{ gap: space.sm }}>{(Platform.OS === 'android' ? (['android', 'ios'] as const) : (['ios', 'android'] as const)).map(button)}</View>
      {done ? <Text role="status">{HELP[done]}</Text> : null}
      {run.error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {run.error.message}
        </Muted>
      ) : null}
      <Muted>{Platform.OS === 'web' ? 'On a computer, this saves a contact file that you can send to your phone. ' : ''}If you export the same contacts again, your phone might add second copies.</Muted>
    </Sheet>
  )
}
