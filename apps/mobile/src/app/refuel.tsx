import { Image } from 'expo-image'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useVehicle } from '@/api/vehicles'
import { RefuelCamera, type PhotoStep } from '@/components/refuel/RefuelCamera'
import { Button, Chip, EmptyState, ErrorState, IconButton, Loading, Muted, Row, Screen, Text } from '@/components/ui'
import { FuelFields } from '@/components/vehicles/FuelFields'
import { blankFuel, fillEconomy, km, lastFill, recentStations, validateFuel, type FuelDraft, type FuelErrors } from '@/components/vehicles/logic'
import { useConnection } from '@/lib/connection'
import { haptics } from '@/lib/haptics'
import { pickCar, rememberLastCar, type Car } from '@/lib/refuel/cars'
import { keepPhoto, photosSupported, readText } from '@/lib/refuel/photos'
import { addFill, serverKey, type QueuedFill } from '@/lib/refuel/queue'
import { readFill } from '@/lib/refuel/read'
import { useFuelSync } from '@/lib/refuel/useRefuel'
import { radius, space, useColors } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/**
 * Quick refuel: a photo of the dash, a photo of the pump, then a form with the
 * numbers. The quick action of the app icon and the link
 * tuis://refuel?vehicle=<id> open it. It is outside the tabs, because those
 * need the server and this screen must work with no reception.
 */
export default function RefuelScreen() {
  const { ready, connection } = useConnection()
  if (!ready) return <Loading />
  if (!connection) return <Redirect href="/connect" />
  return <Refuel server={serverKey(connection)} />
}

interface Shot {
  uri: string
  /** The text in the photo, or null while the phone reads it. */
  lines: string[] | null
}

function Refuel({ server }: { server: string }) {
  const router = useRouter()
  const c = useColors()
  const params = useLocalSearchParams<{ vehicle?: string }>()
  const { cars, vehicles, fills, send } = useFuelSync()
  const [picked, setPicked] = useState<number | null>(null)
  const [step, setStep] = useState<PhotoStep | 'form'>(photosSupported ? 'dash' : 'form')
  const [shots, setShots] = useState<Partial<Record<PhotoStep, Shot>>>({})
  const [edits, setEdits] = useState<Partial<FuelDraft>>({})
  const [errors, setErrors] = useState<FuelErrors>({})
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ clientId: string; car: Car } | null>(null)

  const car = pickCar(cars, picked ?? (Number(params.vehicle) || null))
  const logs = useVehicle(car?.id).data?.fuelLogs
  const last = (logs && lastFill(logs)?.odometer) || car?.odometer || null

  // The numbers from the photos fill the form. What the person types wins.
  const read = useMemo(() => readFill(shots.dash?.lines ?? [], shots.pump?.lines ?? [], last), [shots, last])
  const text = (n: number | null) => (n === null ? '' : String(n))
  const draft: FuelDraft = { ...blankFuel(), odometer: text(read.odometer), litres: text(read.litres), costTotal: text(read.costTotal), ...edits }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (cars.length === 0) {
    return (
      <Frame title="Quick refuel" onClose={close}>
        {vehicles.isPending ? (
          <Loading />
        ) : vehicles.isError ? (
          <ErrorState error={vehicles.error} onRetry={() => vehicles.refetch()} />
        ) : (
          <EmptyState icon="car-outline" title="No vehicles yet" body="Add a vehicle before you record a fill-up." action={<Button label="Open Vehicles" onPress={() => router.replace('/vehicles')} />} />
        )}
      </Frame>
    )
  }

  if (saved) return <Saved saved={saved} waiting={fills.find((f) => f.clientId === saved.clientId) ?? null} onClose={close} />

  if (step !== 'form') {
    const next = () => setStep(step === 'dash' ? 'pump' : 'form')
    return (
      <RefuelCamera
        key={step}
        step={step}
        car={car!.name}
        onPhoto={(uri) => {
          setShots((s) => ({ ...s, [step]: { uri, lines: null } }))
          void readText(uri).then((lines) => setShots((s) => (s[step]?.uri === uri ? { ...s, [step]: { uri, lines } } : s)))
          next()
        }}
        onSkip={next}
        onType={() => setStep('form')}
        onClose={close}
      />
    )
  }

  const save = async () => {
    const result = validateFuel(draft)
    if ('errors' in result) {
      setErrors(result.errors)
      haptics.warn()
      return
    }
    setErrors({})
    setProblem(null)
    setSaving(true)
    try {
      const taken = [shots.dash, shots.pump].filter((s): s is Shot => !!s)
      const photos: QueuedFill['photos'] = []
      for (const shot of taken) photos.push({ file: await keepPhoto(shot.uri) })
      const clientId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
      await addFill({ clientId, server, vehicleId: car!.id, vehicleName: car!.name, body: result.body, photos, error: null })
      rememberLastCar(car!.id)
      haptics.success()
      setSaved({ clientId, car: car! })
      void send()
    } catch {
      setProblem('This device could not save the fill-up. Make some space on the device, then try again.')
    } finally {
      setSaving(false)
    }
  }

  const taken = (['dash', 'pump'] as const).filter((s) => shots[s])
  const reading = taken.some((s) => shots[s]!.lines === null)
  const missing = [taken.includes('dash') && read.odometer === null && 'odometer', taken.includes('pump') && read.litres === null && 'litres', taken.includes('pump') && read.costTotal === null && 'total cost'].filter(Boolean)

  return (
    <Frame title="Quick refuel" onClose={close} footer={<Button label="Save fuel" icon="checkmark" onPress={save} busy={saving} testID="save-refuel" />}>
      {cars.length > 1 ? (
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {cars.map((v) => (
            <Chip key={v.id} label={v.name} icon="car-outline" selected={v.id === car!.id} onPress={() => setPicked(v.id)} />
          ))}
        </Row>
      ) : (
        <Text variant="heading">{car!.name}</Text>
      )}
      {photosSupported && (
        <View style={{ gap: space.sm }}>
          <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
            {(['dash', 'pump'] as const).map((s) => (
              <View key={s} style={{ flex: 1, gap: space.xs }}>
                {shots[s] && <Image source={{ uri: shots[s]!.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: c.surface2 }} contentFit="cover" accessibilityLabel={s === 'dash' ? 'Photo of the odometer' : 'Photo of the pump'} />}
                <Button label={shots[s] ? 'Take again' : s === 'dash' ? 'Dash photo' : 'Pump photo'} kind="secondary" icon="camera-outline" onPress={() => setStep(s)} />
              </View>
            ))}
          </Row>
          {taken.length > 0 && (
            <Muted accessibilityLiveRegion="polite">
              {reading ? 'Tuis reads the photos.' : missing.length > 0 ? `Tuis could not read the ${missing.join(' or the ')}. Type it, and check the other numbers.` : 'These numbers come from the photos. Check them before you save.'}
            </Muted>
          )}
        </View>
      )}
      <FuelFields draft={draft} set={(key, value) => setEdits((e) => ({ ...e, [key]: value }))} errors={errors} last={last} stations={logs ? recentStations(logs) : []} />
      {problem && (
        <Text color={c.error} role="alert">
          {problem}
        </Text>
      )}
    </Frame>
  )
}

/** The end of a fill-up: where the entry is, and its fuel economy when the server has it. */
function Saved({ saved, waiting, onClose }: { saved: { clientId: string; car: Car }; waiting: QueuedFill | null; onClose: () => void }) {
  const c = useColors()
  const router = useRouter()
  const logs = useVehicle(saved.car.id).data?.fuelLogs
  const log = logs?.find((l) => l.clientId === saved.clientId)
  const economy = logs && log ? fillEconomy(logs).get(log.id) : undefined
  return (
    <Frame title="Quick refuel" onClose={onClose} footer={<Button label="Done" onPress={onClose} testID="refuel-done" />}>
      <EmptyState
        icon={waiting ? 'phone-portrait-outline' : 'checkmark-circle-outline'}
        title={waiting ? 'Saved on this device' : 'Fill-up saved'}
        body={waiting ? (waiting.error ?? 'Tuis sends it when it can reach the server. You can close the app.') : `${saved.car.name} is up to date.`}
        action={<Button label="Open the fuel log" kind="ghost" onPress={() => router.replace({ pathname: '/vehicles/[id]', params: { id: String(saved.car.id) } }, KEEP_MAIN)} />}
      />
      {economy ? (
        <View style={{ alignItems: 'center' }}>
          <Text variant="title" color={c.accent}>{`${economy.economy.toFixed(1)} L/100 km`}</Text>
          <Muted>{`Over ${km(economy.distance)} since the last full tank`}</Muted>
        </View>
      ) : null}
    </Frame>
  )
}

function Frame({ title, onClose, footer, children }: { title: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const c = useColors()
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Row style={{ paddingHorizontal: space.md }}>
        <IconButton icon="close" label="Close" onPress={onClose} />
        <Text variant="bodyStrong" role="heading" style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </Text>
        <View style={{ width: 40 }} />
      </Row>
      <Screen contentStyle={{ maxWidth: 560 }}>{children}</Screen>
      {footer && <View style={{ padding: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' }}>{footer}</View>}
    </SafeAreaView>
  )
}
