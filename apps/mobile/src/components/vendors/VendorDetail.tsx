import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useDeleteVendor, useQuotes, useVendor } from '@/api/house'
import { ActionTile, IconTile, NotesBox, openLink, Pill } from '@/components/appliances/shared'
import { mediumDate } from '@/components/appliances/warranty'
import { confirm } from '@/components/chores/ChoreSheets'
import { QuoteRow } from '@/components/quotes/QuoteCard'
import { QuoteFormSheet } from '@/components/quotes/QuoteForm'
import { money } from '@/components/quotes/money'
import { Button, Card, Divider, ErrorState, Loading, Muted, Row, SectionHeader, Text } from '@/components/ui'
import { space } from '@/lib/theme'
import { mailUrl, telUrl, totalCost, webHost, webUrl } from './contact'
import { Stars } from './Stars'
import { VendorFormSheet } from './VendorForm'
import { KEEP_MAIN } from '@/lib/nav'

export function VendorDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const router = useRouter()
  const vendor = useVendor(id)
  const quotes = useQuotes()
  const remove = useDeleteVendor()
  const [editing, setEditing] = useState(false)
  const [quoting, setQuoting] = useState(false)

  if (vendor.isPending) return <Loading />
  if (vendor.isError) return <ErrorState error={vendor.error} onRetry={() => vendor.refetch()} />
  const v = vendor.data
  const spent = totalCost(v.jobHistory)
  const theirQuotes = (quotes.data ?? []).filter((q) => q.vendorId === v.id)

  const onDelete = async () => {
    if (await confirm(`Delete "${v.name}"?`, 'You cannot undo this. Jobs and quotes stay, with no vendor.', 'Delete')) remove.mutate(v.id, { onSuccess: onDeleted })
  }

  return (
    <View style={{ gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="construct-outline" size={52} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text variant="title" accessibilityRole="header">
            {v.name}
          </Text>
          <Stars rating={v.rating} size={18} showValue />
          {v.category ? <Pill label={v.category} /> : null}
        </View>
      </Row>

      {v.phone || v.email || v.website ? (
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch' }}>
          {v.phone ? <ActionTile icon="call-outline" label="Call" detail={v.phone} onPress={() => openLink(telUrl(v.phone!))} testID="call-vendor" /> : null}
          {v.email ? <ActionTile icon="mail-outline" label="Email" detail={v.email} onPress={() => openLink(mailUrl(v.email!))} testID="email-vendor" /> : null}
          {v.website ? <ActionTile icon="globe-outline" label="Website" detail={webHost(v.website)} onPress={() => openLink(webUrl(v.website!))} testID="website-vendor" /> : null}
        </Row>
      ) : (
        <Muted>No contact details. Edit the vendor to add a phone number, an email address or a website.</Muted>
      )}

      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="New quote" icon="document-text-outline" onPress={() => setQuoting(true)} testID="vendor-new-quote" />
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setEditing(true)} testID="edit-vendor" />
        <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} busy={remove.isPending} testID="delete-vendor" />
      </Row>

      {v.notes ? <NotesBox text={v.notes} /> : null}

      <View style={{ gap: space.sm }}>
        <SectionHeader title="Quotes" count={theirQuotes.length} />
        {theirQuotes.length === 0 ? (
          <Muted>No quotes from this vendor.</Muted>
        ) : (
          <Card style={{ padding: 0, gap: 0 }}>
            {theirQuotes.map((q, i) => (
              <View key={q.id}>
                {i > 0 && <Divider />}
                <QuoteRow quote={q} onPress={() => router.push(`/quotes/${q.id}` as Href, KEEP_MAIN)} />
              </View>
            ))}
          </Card>
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeader title="Job history" count={v.jobHistory.length} action={spent > 0 ? <Pill label={`Total ${money(spent, true)}`} tone="good" /> : undefined} />
        {v.jobHistory.length === 0 ? (
          <Muted>No jobs yet. When you complete a chore with this vendor, it shows here.</Muted>
        ) : (
          <Card style={{ padding: 0, gap: 0 }}>
            {v.jobHistory.map((j, i) => (
              <View key={j.id}>
                {i > 0 && <Divider />}
                <Row style={{ padding: space.md, justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="bodyStrong">{j.taskName}</Text>
                    <Muted>{mediumDate(j.completedAt)}</Muted>
                  </View>
                  {j.cost ? <Pill label={j.cost} tone="good" /> : null}
                </Row>
              </View>
            ))}
          </Card>
        )}
      </View>

      <VendorFormSheet key={editing ? 'edit' : 'closed'} open={editing} vendor={v} onClose={() => setEditing(false)} />
      <QuoteFormSheet key={quoting ? 'quote' : 'closed-quote'} open={quoting} vendorId={v.id} onClose={() => setQuoting(false)} />
    </View>
  )
}
