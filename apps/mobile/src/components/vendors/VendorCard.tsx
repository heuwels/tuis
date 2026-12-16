import { View } from 'react-native'
import type { Vendor } from '@/api/house'
import { IconTile, ListCard, openLink, Pill } from '@/components/appliances/shared'
import { IconButton, Muted, Row, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { mailUrl, telUrl, webUrl } from './contact'
import { Stars } from './Stars'

/** Call, email and website buttons. They show only for the details the vendor has. */
export function ContactButtons({ vendor: v }: { vendor: Vendor }) {
  const c = useColors()
  return (
    <Row gap={space.xs}>
      {v.phone ? <IconButton icon="call-outline" label={`Call ${v.name}`} color={c.accent} onPress={() => openLink(telUrl(v.phone!))} /> : null}
      {v.email ? <IconButton icon="mail-outline" label={`Email ${v.name}`} color={c.accent} onPress={() => openLink(mailUrl(v.email!))} /> : null}
      {v.website ? <IconButton icon="globe-outline" label={`Open the website of ${v.name}`} color={c.accent} onPress={() => openLink(webUrl(v.website!))} /> : null}
    </Row>
  )
}

export function VendorCard({ vendor: v, selected, onPress }: { vendor: Vendor; selected?: boolean; onPress: () => void }) {
  return (
    <ListCard onPress={onPress} selected={selected} label={v.name}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="construct-outline" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {v.name}
          </Text>
          <Stars rating={v.rating} />
          {v.phone ? <Muted numberOfLines={1}>{v.phone}</Muted> : null}
        </View>
      </Row>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        {v.category ? <Pill label={v.category} /> : <View />}
        <ContactButtons vendor={v} />
      </Row>
    </ListCard>
  )
}
