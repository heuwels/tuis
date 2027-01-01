import { useState } from 'react'
import { View, type TextInputProps } from 'react-native'
import { useSaveContact, type Contact } from '@/api/contacts'
import { Button, Chip, Field, IconButton, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { CONTACT_LABELS, type ContactEntry } from '@/lib/vcard'
import { birthdayParts, CONTACT_GROUPS, LABEL_NAMES, parseBirthday, type BirthdayParts } from './logic'

const TEXT_KEYS = ['firstName', 'lastName', 'organisation', 'group', 'street', 'suburb', 'state', 'postcode', 'country', 'notes'] as const
type TextKey = (typeof TEXT_KEYS)[number]
interface Draft {
  text: Record<TextKey, string>
  phones: ContactEntry[]
  emails: ContactEntry[]
  birthday: BirthdayParts
}

const fromContact = (x?: Contact): Draft => ({
  text: Object.fromEntries(TEXT_KEYS.map((k) => [k, x?.[k] ?? ''])) as Record<TextKey, string>,
  phones: x?.phones.length ? x.phones : [{ label: 'mobile', value: '' }],
  emails: x?.emails.length ? x.emails : [{ label: 'home', value: '' }],
  birthday: birthdayParts(x?.birthday ?? null),
})

/** The phone numbers or the email addresses, each with its type. */
function Entries({ name, addLabel, list, onChange, testID, ...input }: { name: string; addLabel: string; list: ContactEntry[]; onChange: (list: ContactEntry[]) => void; testID: string } & Pick<TextInputProps, 'placeholder' | 'keyboardType' | 'autoCapitalize' | 'textContentType'>) {
  const c = useColors()
  const set = (i: number, change: Partial<ContactEntry>) => onChange(list.map((e, n) => (n === i ? { ...e, ...change } : e)))
  return (
    <View style={{ gap: space.sm }}>
      {list.map((e, i) => {
        const label = i === 0 ? name : `${name} ${i + 1}`
        return (
          <View key={i} style={{ gap: space.xs }} role="group" aria-label={label}>
            <Row style={{ alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label={label} value={e.value} onChangeText={(value) => set(i, { value })} testID={`${testID}-${i}`} {...input} />
              </View>
              {list.length > 1 ? <IconButton icon="close" label={`Remove ${label.toLowerCase()}`} onPress={() => onChange(list.filter((_, n) => n !== i))} color={c.muted} /> : null}
            </Row>
            <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
              {CONTACT_LABELS.map((l) => (
                <Chip key={l} label={LABEL_NAMES[l]} selected={e.label === l} onPress={() => set(i, { label: l })} />
              ))}
            </Row>
          </View>
        )
      })}
      {list.length < 10 ? <Button label={addLabel} kind="ghost" icon="add" onPress={() => onChange([...list, { label: 'home', value: '' }])} style={{ alignSelf: 'flex-start' }} testID={`add-${testID}`} /> : null}
    </View>
  )
}

/** The form to add or change a contact. Remount it with a new key to reset it. */
export function ContactFormSheet({ open, contact, onClose, onSaved }: { open: boolean; contact?: Contact; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveContact()
  const [draft, setDraft] = useState<Draft>(() => fromContact(contact))
  const [error, setError] = useState<string | null>(null)
  const { text, birthday } = draft
  const setText = (key: TextKey, value: string) => setDraft((d) => ({ ...d, text: { ...d.text, [key]: value } }))
  const setBirthday = (key: keyof BirthdayParts, value: string) => setDraft((d) => ({ ...d, birthday: { ...d.birthday, [key]: value } }))
  // A group from another client stays as a choice.
  const groups = Array.from(new Set([...CONTACT_GROUPS, ...(contact?.group ? [contact.group] : [])]))

  const submit = () => {
    const values = Object.fromEntries(TEXT_KEYS.map((k) => [k, text[k].trim() || null])) as Record<TextKey, string | null>
    if (!values.firstName && !values.lastName && !values.organisation) return setError('Type a name or an organisation.')
    const filled = (list: ContactEntry[]) => list.map((e) => ({ ...e, value: e.value.trim() })).filter((e) => e.value)
    const emails = filled(draft.emails)
    if (emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value))) return setError('Type a valid email address.')
    const date = parseBirthday(birthday)
    if (date === undefined) return setError('Type a day and a month for the birthday, for example 12 and 3. Use four digits for the year, or leave it empty.')
    setError(null)
    save.mutate(
      { id: contact?.id, body: { ...values, phones: filled(draft.phones), emails, birthday: date } },
      {
        onSuccess: (saved) => {
          haptics.success()
          onSaved?.(saved.id)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  const field = (key: TextKey, label: string, basis: number, props: TextInputProps = {}) => (
    <View style={{ flexGrow: 1, flexBasis: basis }}>
      <Field label={label} value={text[key]} onChangeText={(v) => setText(key, v)} testID={`contact-${key}`} {...props} />
    </View>
  )
  const line = { alignItems: 'flex-start', flexWrap: 'wrap' } as const

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={contact ? 'Edit contact' : 'New contact'}
      footer={
        <>
          {error ? (
            <Muted style={{ color: c.error }} role="alert">
              {error}
            </Muted>
          ) : null}
          <Button label={contact ? 'Save' : 'Add contact'} onPress={submit} busy={save.isPending} testID="save-contact" />
        </>
      }>
      <Row style={line}>
        {field('firstName', 'First name', 130, { textContentType: 'givenName' })}
        {field('lastName', 'Last name', 130, { textContentType: 'familyName' })}
      </Row>
      <Row>{field('organisation', 'Organisation', 200, { placeholder: 'For example, a school or a clinic', textContentType: 'organizationName' })}</Row>
      <View style={{ gap: space.xs }} role="group" aria-label="Group">
        <Text variant="label" color={c.textSoft}>
          Group
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <Chip key={g} label={g} selected={text.group === g} onPress={() => setText('group', text.group === g ? '' : g)} />
          ))}
        </Row>
      </View>
      <Entries name="Phone" addLabel="Add a phone number" list={draft.phones} onChange={(phones) => setDraft((d) => ({ ...d, phones }))} testID="contact-phone" placeholder="0400 000 000" keyboardType="phone-pad" textContentType="telephoneNumber" />
      <Entries name="Email" addLabel="Add an email address" list={draft.emails} onChange={(emails) => setDraft((d) => ({ ...d, emails }))} testID="contact-email" placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
      <Row>{field('street', 'Street', 200, { textContentType: 'fullStreetAddress' })}</Row>
      <Row style={line}>
        {field('suburb', 'Suburb', 160)}
        {field('state', 'State', 70)}
        {field('postcode', 'Postcode', 90)}
      </Row>
      <Row>{field('country', 'Country', 200)}</Row>
      <View style={{ gap: space.xs }} role="group" aria-label="Birthday">
        <Text variant="label" color={c.textSoft}>
          Birthday
        </Text>
        <Row>
          {(['day', 'month', 'year'] as const).map((k) => (
            <View key={k} style={{ flex: k === 'year' ? 2 : 1 }}>
              <Field value={birthday[k]} onChangeText={(v) => setBirthday(k, v)} placeholder={{ day: 'Day', month: 'Month', year: 'Year (optional)' }[k]} keyboardType="number-pad" maxLength={k === 'year' ? 4 : 2} testID={`contact-birthday-${k}`} />
            </View>
          ))}
        </Row>
      </View>
      <Field label="Notes" value={text.notes} onChangeText={(v) => setText('notes', v)} multiline testID="contact-notes" />
    </Sheet>
  )
}
