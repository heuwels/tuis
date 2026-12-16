import { useState } from 'react'
import { View } from 'react-native'
import { useSaveVendor, type Vendor, type VendorWriteRequest } from '@/api/house'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { VENDOR_CATEGORIES, webUrl } from './contact'
import { StarInput } from './Stars'

interface Draft {
  name: string
  category: string
  phone: string
  email: string
  website: string
  notes: string
  rating: number | null
}

const fromVendor = (v?: Vendor): Draft => ({
  name: v?.name ?? '',
  category: v?.category ?? '',
  phone: v?.phone ?? '',
  email: v?.email ?? '',
  website: v?.website ?? '',
  notes: v?.notes ?? '',
  rating: v?.rating ?? null,
})

/** The form to add or change a vendor. Remount it with a new key to reset it. */
export function VendorFormSheet({ open, vendor, onClose, onSaved }: { open: boolean; vendor?: Vendor; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveVendor()
  const [draft, setDraft] = useState<Draft>(() => fromVendor(vendor))
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = () => {
    if (!draft.name.trim()) return setError('Type a name for the vendor.')
    const email = draft.email.trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Type a valid email address.')
    const website = draft.website.trim()
    const body: VendorWriteRequest = {
      name: draft.name.trim(),
      category: draft.category || null,
      phone: draft.phone.trim() || null,
      email: email || null,
      website: website ? webUrl(website) : null,
      notes: draft.notes.trim() || null,
      rating: draft.rating,
    }
    save.mutate(
      { id: vendor?.id, body },
      {
        onSuccess: (r) => {
          haptics.success()
          onSaved?.(r.id)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title={vendor ? 'Edit vendor' : 'New vendor'} footer={<Button label={vendor ? 'Save' : 'Add vendor'} onPress={submit} busy={save.isPending} testID="save-vendor" />}>
      <Field label="Name" value={draft.name} onChangeText={(v) => set('name', v)} placeholder="For example, Harbour Plumbing" testID="vendor-name" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Category
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {VENDOR_CATEGORIES.map((cat) => (
            <Chip key={cat} label={cat} selected={draft.category === cat} onPress={() => set('category', draft.category === cat ? '' : cat)} />
          ))}
        </Row>
      </View>
      <Row style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field label="Phone" value={draft.phone} onChangeText={(v) => set('phone', v)} placeholder="0400 000 000" keyboardType="phone-pad" textContentType="telephoneNumber" testID="vendor-phone" />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 200 }}>
          <Field label="Email" value={draft.email} onChangeText={(v) => set('email', v)} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
        </View>
      </Row>
      <Field label="Website" value={draft.website} onChangeText={(v) => set('website', v)} placeholder="https://" keyboardType="url" autoCapitalize="none" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Rating
        </Text>
        <StarInput value={draft.rating} onChange={(v) => set('rating', v)} />
      </View>
      <Field label="Notes" value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
      {error && (
        <Muted style={{ color: c.error }} role="alert">
          {error}
        </Muted>
      )}
    </Sheet>
  )
}
