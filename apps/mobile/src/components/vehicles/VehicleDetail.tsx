import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { storedImageSource } from '@/api/uploads'
import { useDeleteFuel, useDeleteVehicle, useVehicle, useVehicleCosts, type FuelLog, type VehicleService, type VehicleWithDetails } from '@/api/vehicles'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Divider, ErrorState, IconButton, Loading, Muted, Row, SectionHeader, Sheet, Text } from '@/components/ui'
import { placeOf, usePlaceName } from '@/components/site/PlacePicker'
import { useConnection } from '@/lib/connection'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors } from '@/lib/theme'
import { FuelEconomy } from './FuelEconomy'
import { FuelSheet } from './FuelSheet'
import { fillEconomy, km, longDate, money, moneyWhole, perLitre, vehicleSubtitle } from './logic'
import { ExpiryPill, InfoRow, Pill, StatGrid, StatTile } from './parts'
import { useRouter } from 'expo-router'
import { useRecurringCosts } from '@/api/recurring'
import { CostList, costHref } from '@/components/finance/Recurring'
import { inUse, yearlyTotal } from '@/components/finance/recurringLogic'
import { CostSheet, type CostPreset } from '@/components/finance/RecurringSheets'
import { useHouseholdId } from '@/lib/identity'
import { ServiceSheet } from './ServiceSheet'
import { VehicleFormSheet } from './VehicleForm'
import { KEEP_MAIN } from '@/lib/nav'

const FUEL_PAGE = 8

/** The insurance, the rego and the other recurring costs of the vehicle. */
function VehicleCosts({ v }: { v: VehicleWithDetails }) {
  const hid = useHouseholdId()
  const router = useRouter()
  const costs = useRecurringCosts(hid)
  const [adding, setAdding] = useState<{ key: number; preset: CostPreset } | null>(null)
  if (!costs.data) return null
  const mine = inUse(costs.data).filter((x) => x.vehicleId === v.id)
  const add = (preset: CostPreset) => setAdding({ key: Date.now(), preset: { vehicleId: v.id, ...preset } })
  return (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Rego, insurance and other renewals" count={mine.length || undefined} />
      {mine.length > 0 && (
        <>
          <Muted>{`${moneyWhole(yearlyTotal(mine))} a year, on top of fuel and services`}</Muted>
          <CostList costs={mine} />
        </>
      )}
      <Row style={{ flexWrap: 'wrap' }}>
        {!v.regoCostId && <Button label="Add rego" kind="secondary" icon="add" onPress={() => add({ name: `${v.name} rego`, kind: 'bill', isRego: true, nextDue: v.regoExpiry })} testID="add-rego-cost" />}
        {!v.insuranceCostId && <Button label="Add insurance" kind="secondary" icon="add" onPress={() => add({ name: `${v.name} insurance`, kind: 'insurance', provider: v.insuranceProvider, nextDue: v.insuranceExpiry })} />}
      </Row>
      <CostSheet key={adding?.key ?? 'closed'} hid={hid} open={!!adding} preset={adding?.preset} onClose={() => setAdding(null)} onSaved={(id) => router.push(costHref(id), KEEP_MAIN)} />
    </View>
  )
}

function Summary({ v }: { v: VehicleWithDetails }) {
  const c = useColors()
  const place = usePlaceName(placeOf(v))
  const dates = [
    { label: 'Rego', date: v.regoExpiry },
    { label: 'Insurance', date: v.insuranceExpiry },
    { label: 'Warranty', date: v.warrantyExpiryDate },
  ].filter((d): d is { label: string; date: string } => !!d.date)
  return (
    <Card style={{ gap: 0 }}>
      {dates.length > 0 && (
        <View style={{ gap: space.xs, paddingBottom: space.sm }}>
          {dates.map((d) => (
            <Row key={d.label} style={{ justifyContent: 'space-between' }}>
              <Text variant="small" color={c.muted}>{`${d.label} expiry`}</Text>
              <Row gap={space.sm}>
                <Text variant="small">{longDate(d.date)}</Text>
                <ExpiryPill label={d.label} date={d.date} />
              </Row>
            </Row>
          ))}
        </View>
      )}
      {dates.length > 0 && <Divider />}
      <InfoRow label="Odometer" value={v.currentOdometer ? km(v.currentOdometer) : null} />
      <InfoRow label="Registration" value={v.regoNumber ? `${v.regoNumber}${v.regoState ? ` (${v.regoState})` : ''}` : null} />
      <InfoRow label="Insurer" value={v.insuranceProvider} />
      <InfoRow label="Warranty limit" value={v.warrantyExpiryKm ? km(v.warrantyExpiryKm) : null} />
      <InfoRow label="On the site plan" value={place} />
      <InfoRow label="Colour" value={v.colour} />
      <InfoRow label="VIN" value={v.vin} />
      <InfoRow label="Purchased" value={v.purchaseDate ? `${longDate(v.purchaseDate)}${v.purchasePrice ? ` · ${moneyWhole(v.purchasePrice)}` : ''}` : v.purchasePrice ? moneyWhole(v.purchasePrice) : null} />
      {v.notes ? (
        <View style={{ paddingTop: space.sm, gap: 2 }}>
          <Text variant="small" color={c.muted}>
            Notes
          </Text>
          <Text selectable>{v.notes}</Text>
        </View>
      ) : null}
    </Card>
  )
}

function Costs({ vehicleId }: { vehicleId: number }) {
  const c = useColors()
  const costs = useVehicleCosts(vehicleId)
  if (costs.isPending) return <Loading />
  if (costs.isError) return <ErrorState error={costs.error} onRetry={() => costs.refetch()} />
  const s = costs.data
  return (
    <StatGrid>
      <StatTile label="Running cost" value={money(s.totalCost)} color={c.accent} detail={s.costPerKm ? `$${s.costPerKm.toFixed(2)} per km` : undefined} />
      <StatTile label="Fuel" value={money(s.totalFuelCost)} detail={s.totalFuelLitres > 0 ? `${s.totalFuelLitres.toFixed(1)} L` : undefined} />
      <StatTile label="Services" value={money(s.totalServiceCost)} />
      <StatTile label="Distance tracked" value={km(s.totalKmTracked)} detail={s.avgFuelConsumption ? `Average ${s.avgFuelConsumption.toFixed(1)} L/100 km` : undefined} />
    </StatGrid>
  )
}

/** The photos of a fill-up. A tap on one shows it large. */
function FuelPhotos({ log }: { log: FuelLog }) {
  const c = useColors()
  const { connection } = useConnection()
  const [open, setOpen] = useState(false)
  const sources = (log.photos ?? []).map((p) => storedImageSource(connection, p)).filter((s) => s !== null)
  if (sources.length === 0) return null
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Photos of the fill-up of ${longDate(log.date)}`} style={{ flexDirection: 'row', gap: space.xs, alignSelf: 'flex-start' }}>
        {sources.map((s) => (
          <Image key={s.uri} source={s} style={{ width: 56, height: 44, borderRadius: radius.sm, backgroundColor: c.surface2 }} contentFit="cover" />
        ))}
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={longDate(log.date)}>
        {sources.map((s) => (
          <Image key={s.uri} source={s} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: c.surface2 }} contentFit="contain" />
        ))}
      </Sheet>
    </>
  )
}

function FuelRow({ log, economy, onDelete }: { log: FuelLog; economy?: { distance: number; economy: number }; onDelete: () => void }) {
  const c = useColors()
  const details = [km(log.odometer), `${log.litres.toFixed(2)} L`, log.costPerLitre ? perLitre(log.costPerLitre) : null, log.station].filter(Boolean).join(' · ')
  return (
    <Row style={{ alignItems: 'flex-start', paddingVertical: space.sm }} gap={space.md}>
      <View style={{ width: 36, height: 36, borderRadius: radius.pill, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="water-outline" size={18} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="bodyStrong">{longDate(log.date)}</Text>
          <Text variant="bodyStrong">{money(log.costTotal)}</Text>
        </Row>
        <Muted>{details}</Muted>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {log.isFullTank === 0 && <Pill label="Part fill" fg={c.today} bg={c.todaySoft} />}
          {economy && <Pill label={`${economy.economy.toFixed(1)} L/100 km over ${km(economy.distance)}`} fg={c.textSoft} bg={c.surface2} />}
        </Row>
        <FuelPhotos log={log} />
        {log.notes ? <Muted style={{ fontStyle: 'italic' }}>{log.notes}</Muted> : null}
      </View>
      <IconButton icon="trash-outline" label={`Delete the fuel entry of ${longDate(log.date)}`} color={c.muted} size={18} onPress={onDelete} />
    </Row>
  )
}

function FuelLogList({ vehicle }: { vehicle: VehicleWithDetails }) {
  const remove = useDeleteFuel(vehicle.id)
  const [all, setAll] = useState(false)
  const economy = useMemo(() => fillEconomy(vehicle.fuelLogs), [vehicle.fuelLogs])
  const logs = all ? vehicle.fuelLogs : vehicle.fuelLogs.slice(0, FUEL_PAGE)
  if (vehicle.fuelLogs.length === 0) return <Muted>No fuel entries yet. Add one at your next fill-up.</Muted>
  return (
    <Card style={{ paddingVertical: space.xs, gap: 0 }}>
      {logs.map((log, i) => (
        <View key={log.id}>
          {i > 0 && <Divider />}
          <FuelRow
            log={log}
            economy={economy.get(log.id)}
            onDelete={async () => {
              if (await confirm('Delete this fuel entry?', 'You cannot undo this.', 'Delete')) {
                haptics.tap()
                remove.mutate(log.id)
              }
            }}
          />
        </View>
      ))}
      {vehicle.fuelLogs.length > FUEL_PAGE && <Button kind="ghost" label={all ? 'Show fewer' : `Show all ${vehicle.fuelLogs.length}`} onPress={() => setAll(!all)} />}
    </Card>
  )
}

function ServiceRow({ s }: { s: VehicleService }) {
  const c = useColors()
  const meta = [longDate(s.date), s.odometer ? km(s.odometer) : null, s.vendorName].filter(Boolean).join(' · ')
  return (
    <Row style={{ alignItems: 'flex-start', paddingVertical: space.sm }} gap={space.md}>
      <View style={{ width: 36, height: 36, borderRadius: radius.pill, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="construct-outline" size={18} color={c.textSoft} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {s.description}
          </Text>
          {s.cost ? <Text variant="bodyStrong">{money(s.cost)}</Text> : null}
        </Row>
        <Muted>{meta}</Muted>
        {(s.serviceType || s.isDiy) && (
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {s.serviceType && <Pill label={s.serviceType} fg={c.textSoft} bg={c.surface2} />}
            {s.isDiy ? <Pill label="DIY" fg={c.accent} bg={c.accentSoft} /> : null}
          </Row>
        )}
        {s.notes ? <Muted style={{ fontStyle: 'italic' }}>{s.notes}</Muted> : null}
      </View>
    </Row>
  )
}

function ServiceList({ services }: { services: VehicleService[] }) {
  if (services.length === 0) return <Muted>No services yet.</Muted>
  return (
    <Card style={{ paddingVertical: space.xs, gap: 0 }}>
      {services.map((s, i) => (
        <View key={s.id}>
          {i > 0 && <Divider />}
          <ServiceRow s={s} />
        </View>
      ))}
    </Card>
  )
}

type SheetName = 'fuel' | 'service' | 'edit' | null

/**
 * The vehicle screen: summary, costs, fuel economy, fuel log and services.
 * With `columns`, it puts the sections in two columns for a wide screen.
 */
export function VehicleDetail({ id, columns = false, onDeleted }: { id: number; columns?: boolean; onDeleted?: () => void }) {
  const vehicle = useVehicle(id)
  const remove = useDeleteVehicle()
  const [sheet, setSheet] = useState<SheetName>(null)
  // A new key for each opening resets the form in the sheet.
  const [opened, setOpened] = useState(0)
  const show = (s: SheetName) => {
    setOpened((n) => n + 1)
    setSheet(s)
  }
  const close = () => setSheet(null)

  if (vehicle.isPending) return <Loading />
  if (vehicle.isError) return <ErrorState error={vehicle.error} onRetry={() => vehicle.refetch()} />
  const v = vehicle.data
  const subtitle = vehicleSubtitle(v)

  const header = (
    <View style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Text variant="title" role="heading" aria-level={1}>
          {v.name}
        </Text>
        {subtitle ? <Muted variant="body">{subtitle}</Muted> : null}
      </View>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Add fuel" icon="water-outline" onPress={() => show('fuel')} testID="add-fuel" />
        <Button label="Add service" kind="secondary" icon="construct-outline" onPress={() => show('service')} testID="add-service" />
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => show('edit')} testID="edit-vehicle" />
        <Button
          label="Delete"
          kind="ghost"
          icon="trash-outline"
          busy={remove.isPending}
          onPress={async () => {
            if (await confirm(`Delete "${v.name}"?`, 'This also deletes its fuel entries and services. You cannot undo this.', 'Delete')) {
              remove.mutate(v.id, { onSuccess: onDeleted })
            }
          }}
        />
      </Row>
    </View>
  )

  const summary = (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Summary" />
      <Summary v={v} />
    </View>
  )
  const costs = (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Costs" />
      <Costs vehicleId={v.id} />
    </View>
  )
  const renewals = <VehicleCosts v={v} />
  const economy = (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Fuel economy" />
      <FuelEconomy vehicleId={v.id} />
    </View>
  )
  const fuel = (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Fuel log" count={v.fuelLogs.length} action={<Button kind="ghost" label="Add" icon="add" onPress={() => show('fuel')} />} />
      <FuelLogList vehicle={v} />
      <Muted selectable>{`Link for an NFC tag in this vehicle: tuis://refuel?vehicle=${v.id}`}</Muted>
    </View>
  )
  const services = (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="Services" count={v.services.length} action={<Button kind="ghost" label="Add" icon="add" onPress={() => show('service')} />} />
      <ServiceList services={v.services} />
    </View>
  )

  return (
    <View style={{ gap: space.lg }}>
      {header}
      {columns ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.lg }}>
            {summary}
            {costs}
            {renewals}
            {services}
          </View>
          <View style={{ flex: 1, gap: space.lg }}>
            {economy}
            {fuel}
          </View>
        </View>
      ) : (
        <>
          {summary}
          {costs}
          {renewals}
          {fuel}
          {economy}
          {services}
        </>
      )}
      <FuelSheet key={`fuel-${opened}`} open={sheet === 'fuel'} vehicleId={v.id} logs={v.fuelLogs} onClose={close} />
      <ServiceSheet key={`service-${opened}`} open={sheet === 'service'} vehicleId={v.id} onClose={close} />
      <VehicleFormSheet key={`edit-${opened}`} open={sheet === 'edit'} vehicle={v} onClose={close} />
    </View>
  )
}
