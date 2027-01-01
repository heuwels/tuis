import { useState } from 'react'
import { View } from 'react-native'
import { useContacts, useDeleteContact } from '@/api/contacts'
import { ActionTile, Fact, Facts, NotesBox, openLink, Pill } from '@/components/appliances/shared'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, EmptyState, ErrorState, Loading, Muted, Row, Text } from '@/components/ui'
import { mailUrl, telUrl } from '@/components/vendors/contact'
import { space, useColors } from '@/lib/theme'
import { contactName } from '@/lib/vcard'
import { ContactIcon } from './ContactCard'
import { ContactFormSheet } from './ContactForm'
import { ExportSheet } from './ExportSheet'
import { addressLines, birthdayText, LABEL_NAMES } from './logic'

export function ContactDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const c = useColors()
  const contacts = useContacts()
  const remove = useDeleteContact()
  const [sheet, setSheet] = useState<'edit' | 'export' | null>(null)

  if (contacts.isPending) return <Loading />
  if (contacts.isError) return <ErrorState error={contacts.error} onRetry={() => contacts.refetch()} />
  const x = contacts.data.find((p) => p.id === id)
  if (!x) return <EmptyState icon="person-outline" title="This contact is gone" body="Someone in your household might have deleted it." />

  const name = contactName(x)
  const address = addressLines(x)
  const mobile = x.phones.find((p) => p.label === 'mobile')

  const onDelete = async () => {
    if (await confirm(`Delete “${name}”?`, 'You cannot undo this.', 'Delete')) remove.mutate(x.id, { onSuccess: onDeleted })
  }

  return (
    <View style={{ gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <ContactIcon contact={x} size={52} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          {x.organisation && x.organisation !== name ? <Muted>{x.organisation}</Muted> : null}
          {x.group ? <Pill label={x.group} /> : null}
        </View>
      </Row>

      {x.phones.length + x.emails.length > 0 ? (
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch' }}>
          {x.phones.map((p, i) => (
            <ActionTile key={`p${i}`} icon="call-outline" label={`Call ${LABEL_NAMES[p.label].toLowerCase()}`} detail={p.value} onPress={() => openLink(telUrl(p.value))} testID={`call-contact-${i}`} />
          ))}
          {mobile ? <ActionTile icon="chatbubble-outline" label="Message" detail={mobile.value} onPress={() => openLink(telUrl(mobile.value).replace(/^tel:/, 'sms:'))} testID="message-contact" /> : null}
          {x.emails.map((e, i) => (
            <ActionTile key={`e${i}`} icon="mail-outline" label={`Email ${LABEL_NAMES[e.label].toLowerCase()}`} detail={e.value} onPress={() => openLink(mailUrl(e.value))} testID={`email-contact-${i}`} />
          ))}
        </Row>
      ) : (
        <Muted>No phone number or email address yet. Edit the contact to add one.</Muted>
      )}

      {address.length > 0 || x.birthday ? (
        <Facts>
          {address.length > 0 ? <Fact label="Address" value={address.join('\n')} /> : null}
          {x.birthday ? <Fact label="Birthday" value={birthdayText(x.birthday)} /> : null}
        </Facts>
      ) : null}

      {x.notes ? <NotesBox text={x.notes} /> : null}

      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Export" icon="share-outline" onPress={() => setSheet('export')} testID="export-contact" />
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setSheet('edit')} testID="edit-contact" />
        <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} busy={remove.isPending} testID="delete-contact" />
      </Row>
      {remove.error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {remove.error.message}
        </Muted>
      ) : null}

      <ContactFormSheet key={sheet === 'edit' ? 'edit' : 'closed'} open={sheet === 'edit'} contact={x} onClose={() => setSheet(null)} />
      <ExportSheet key={sheet === 'export' ? 'export' : 'closed-export'} open={sheet === 'export'} contact={x} onClose={() => setSheet(null)} />
    </View>
  )
}
