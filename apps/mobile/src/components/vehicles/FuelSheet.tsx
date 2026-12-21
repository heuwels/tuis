import { useState } from 'react'
import { useAddFuel, type FuelLog } from '@/api/vehicles'
import { Button, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useColors } from '@/lib/theme'
import { FuelFields } from './FuelFields'
import { blankFuel, lastFill, recentStations, validateFuel, type FuelDraft, type FuelErrors } from './logic'

/** The form to add a fill-up. It puts the big number fields first, so it is quick to use at the pump. */
export function FuelSheet({ open, vehicleId, logs, onClose }: { open: boolean; vehicleId: number; logs: FuelLog[]; onClose: () => void }) {
  const c = useColors()
  const add = useAddFuel(vehicleId)
  const [draft, setDraft] = useState<FuelDraft>(() => blankFuel())
  const [errors, setErrors] = useState<FuelErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)

  const submit = () => {
    const result = validateFuel(draft)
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

  return (
    <Sheet open={open} onClose={onClose} title="Add fuel" footer={<Button label="Save fuel" icon="checkmark" onPress={submit} busy={add.isPending} testID="save-fuel" />}>
      <FuelFields draft={draft} set={(key, value) => setDraft((d) => ({ ...d, [key]: value }))} errors={errors} last={lastFill(logs)?.odometer ?? null} stations={recentStations(logs)} autoFocus />
      {serverError && (
        <Text color={c.error} role="alert">
          {serverError}
        </Text>
      )}
    </Sheet>
  )
}
