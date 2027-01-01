import { View } from 'react-native'
import type { Contact } from '@/api/contacts'
import { IconTile, ListCard, openLink } from '@/components/appliances/shared'
import { IconButton, Muted, Row, Text } from '@/components/ui'
import { telUrl } from '@/components/vendors/contact'
import { space, useColors } from '@/lib/theme'
import { contactName } from '@/lib/vcard'

/** The first letter of a person, or a building for an organisation. */
export function ContactIcon({ contact: x, size = 40 }: { contact: Contact; size?: number }) {
  const c = useColors()
  if (!x.firstName && !x.lastName) return <IconTile icon="business-outline" size={size} />
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
      <Text variant="heading" color={c.accentInk}>
        {contactName(x).slice(0, 1).toUpperCase()}
      </Text>
    </View>
  )
}

export function ContactCard({ contact: x, selected, onPress }: { contact: Contact; selected?: boolean; onPress: () => void }) {
  const c = useColors()
  const name = contactName(x)
  const phone = x.phones[0]?.value
  const detail = phone ?? x.emails[0]?.value ?? x.organisation
  return (
    <ListCard onPress={onPress} selected={selected} label={name}>
      <Row style={{ gap: space.md }}>
        <ContactIcon contact={x} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
          {detail && detail !== name ? <Muted numberOfLines={1}>{detail}</Muted> : null}
        </View>
        {phone ? <IconButton icon="call-outline" label={`Call ${name}`} color={c.accent} onPress={() => openLink(telUrl(phone))} /> : null}
      </Row>
    </ListCard>
  )
}
