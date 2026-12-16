import { useState } from 'react'
import { View } from 'react-native'
import { SERVICE_TYPES, useAddService, useVehicleVendors } from '@/api/vehicles'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useHouseholdId } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { blankService, validateService, type ServiceDraft, type ServiceErrors } from './logic'
import { CheckRow, DateField } from './parts'

export function ServiceSheet({ open, vehicleId, onClose }: { open: boolean; vehicleId: number; onClose: () => void }) {
  const c = useColors()
  const hid = useHouseholdId()
  const vendors = useVehicleVendors(hid, open)
  const add = useAddService(vehicleId)
  const [draft, setDraft] = useState<ServiceDraft>(() => blankService())
  const [errors, setErrors] = useState<ServiceErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const set = <K extends keyof ServiceDraft>(key: K, value: ServiceDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = () => {
    const result = validateService(draft)
    if ('errors' in result) {
      setErrors(result.errors)
      haptics.warn()
      return
    }
    setErrors({})
    add.mutate(result.body, {
      onSuccess: () => {
        haptics.success()
        onClose()
      },
      onError: (e) => setServerError(e.message),
    })
  }

  const vendorList = vendors.data ?? []

  return (
    <Sheet open={open} onClose={onClose} title="Add service" footer={<Button label="Save service" icon="checkmark" onPress={submit} busy={add.isPending} testID="save-service" />}>
      <Field label="What was done" value={draft.description} onChangeText={(v) => set('description', v)} placeholder="For example, 60,000 km service" error={errors.description} testID="service-description" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Type
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {SERVICE_TYPES.map((t) => (
            <Chip key={t} label={t} selected={draft.serviceType === t} onPress={() => set('serviceType', draft.serviceType === t ? null : t)} />
          ))}
        </Row>
      </View>
      <DateField label="Date" value={draft.date} onChange={(v) => set('date', v)} error={errors.date} />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Odometer (km)" value={draft.odometer} onChangeText={(v) => set('odometer', v)} keyboardType="number-pad" inputMode="numeric" error={errors.odometer} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Cost ($)" value={draft.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" inputMode="decimal" error={errors.cost} testID="service-cost" />
        </View>
      </Row>
      <CheckRow label="I did it myself (DIY)" checked={draft.isDiy} onChange={(v) => setDraft((d) => ({ ...d, isDiy: v, vendorId: v ? null : d.vendorId }))} />
      {!draft.isDiy && (
        <View style={{ gap: space.xs }}>
          <Text variant="label" color={c.textSoft}>
            Vendor
          </Text>
          {vendors.isPending ? (
            <Muted>Wait for the vendors.</Muted>
          ) : vendorList.length === 0 ? (
            <Muted>No vendors. Add vendors in the Vendors area to choose one here.</Muted>
          ) : (
            <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
              {vendorList.map((v) => (
                <Chip key={v.id} label={v.name} selected={draft.vendorId === v.id} onPress={() => set('vendorId', draft.vendorId === v.id ? null : v.id)} />
              ))}
            </Row>
          )}
        </View>
      )}
      <Field label="Notes" value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
      {serverError && (
        <Text color={c.error} role="alert">
          {serverError}
        </Text>
      )}
    </Sheet>
  )
}
