import { Ionicons } from '@expo/vector-icons'
import { useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useSettingsApi } from '@/api/settings'
import { PERSON_COLOURS, setupError, type SetupInput } from '@/components/settings/logic'
import { ColourPicker } from '@/components/settings/shared'
import { Button, Card, Checkbox, Field, IconButton, Muted, Row, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors } from '@/lib/theme'

type Person = SetupInput['people'][number]

const STEPS = ['Welcome', 'People', 'Household', 'Start', 'Done'] as const

/** What the wizard made on the server, so that "Try again" does not make it twice. */
interface Progress {
  userId?: number
  householdId?: number
  seeded?: boolean
  others: number
}

function StepDots({ step }: { step: number }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.xs }} role="progressbar" aria-label={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
      {STEPS.map((s, i) => (
        <View key={s} style={{ width: i === step ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i <= step ? c.accent : c.line }} />
      ))}
    </View>
  )
}

function Toggle({ checked, onPress, title, body }: { checked: boolean; onPress: () => void; title: string; body: string }) {
  const c = useColors()
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: checked ? c.accent : c.line, backgroundColor: c.surface }, pressed && { opacity: 0.85 }]}>
      <Checkbox checked={checked} onPress={onPress} label={title} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Muted>{body}</Muted>
      </View>
    </Pressable>
  )
}

/**
 * The first-run setup: the people, the household and the starter content.
 * It uses the same API calls as the old web setup page. It makes the first
 * person and the household before POST /api/setup, because the server refuses
 * the setup when it has more than one person.
 */
export function SetupWizard({ onBegin, onDone }: { onBegin: () => void; onDone: (userId: number, householdId: number) => void }) {
  const c = useColors()
  const api = useSettingsApi()
  const [step, setStep] = useState(0)
  const [people, setPeople] = useState<Person[]>([{ name: '', color: PERSON_COLOURS[0].hex }])
  const [household, setHousehold] = useState('Home')
  const [seedChores, setSeedChores] = useState(true)
  const [seedShopping, setSeedShopping] = useState(true)
  const [seedRecipes, setSeedRecipes] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // After the first call to the server, the earlier steps cannot change.
  const [started, setStarted] = useState(false)
  const progress = useRef<Progress>({ others: 0 })

  const update = (index: number, change: Partial<Person>) => setPeople((list) => list.map((p, i) => (i === index ? { ...p, ...change } : p)))
  const input: SetupInput = { people, household, seedChores, seedShopping, seedRecipes }

  const next = () => {
    const problem = setupError(step, input)
    setError(problem)
    if (problem) return
    if (step === 0) onBegin()
    setStep(step + 1)
  }
  const back = () => {
    setError(null)
    setStep(step - 1)
  }

  const finish = async () => {
    setBusy(true)
    setStarted(true)
    setError(null)
    const p = progress.current
    try {
      const [first, ...others] = people.filter((x) => x.name.trim())
      p.userId ??= Number((await api.users.create({ name: first.name.trim(), color: first.color })).id)
      p.householdId ??= Number((await api.households.create({ name: household.trim(), userId: p.userId })).id)
      if (!p.seeded && (seedChores || seedShopping || seedRecipes)) {
        await api.setup.seed({ seedChores, seedShopping, seedRecipes, householdId: p.householdId })
      }
      p.seeded = true
      for (const other of others.slice(p.others)) {
        const { id } = await api.users.create({ name: other.name.trim(), color: other.color })
        await api.households.addMember(p.householdId, { userId: Number(id), role: 'member' })
        p.others++
      }
      haptics.success()
      setStep(4)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot complete the setup. Try again.')
    } finally {
      setBusy(false)
    }
  }

  let body: React.ReactNode
  switch (step) {
    case 0:
      body = (
        <View style={{ alignItems: 'center', gap: space.md }}>
          <View style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="home-outline" size={32} color={c.accent} />
          </View>
          <Text variant="title" role="heading" style={{ textAlign: 'center' }}>
            Welcome to Tuis
          </Text>
          <Muted variant="body" style={{ textAlign: 'center' }}>
            Tuis helps your household with chores, meals, shopping and more. Set it up in four short steps.
          </Muted>
        </View>
      )
      break
    case 1:
      body = (
        <>
          <Text variant="heading" role="heading">
            Who lives here?
          </Text>
          <Muted>Start with your name. You can add the other people now or later in Settings.</Muted>
          {people.map((person, index) => (
            <Card key={index} style={{ gap: space.md }}>
              <Row style={{ alignItems: 'flex-end' }}>
                <View style={{ flex: 1 }}>
                  <Field label={index === 0 ? 'Your name' : `Person ${index + 1}`} value={person.name} onChangeText={(name) => update(index, { name })} placeholder="Name" autoFocus={index === 0} testID={index === 0 ? 'setup-name' : undefined} />
                </View>
                {index > 0 && <IconButton icon="trash-outline" label={`Remove person ${index + 1}`} color={c.error} onPress={() => setPeople((list) => list.filter((_, i) => i !== index))} />}
              </Row>
              <ColourPicker value={person.color} onChange={(color) => update(index, { color })} />
            </Card>
          ))}
          <Button label="Add a person" kind="secondary" icon="person-add-outline" onPress={() => setPeople((list) => [...list, { name: '', color: PERSON_COLOURS[list.length % PERSON_COLOURS.length].hex }])} />
        </>
      )
      break
    case 2:
      body = (
        <>
          <Text variant="heading" role="heading">
            Name your household
          </Text>
          <Muted>A household has its own chores. You can add more households later.</Muted>
          <Field label="Household name" value={household} onChangeText={setHousehold} placeholder="For example, Home" testID="setup-household" onSubmitEditing={next} />
        </>
      )
      break
    case 3:
      body = (
        <>
          <Text variant="heading" role="heading">
            Starter content
          </Text>
          <Muted>Tuis can add some sample content. You can change or delete it later.</Muted>
          <Toggle checked={seedChores} onPress={() => setSeedChores(!seedChores)} title="Common chores" body="Chores for the kitchen, bathroom, bedroom, living room, garden and laundry, each with a frequency." />
          <Toggle checked={seedShopping} onPress={() => setSeedShopping(!seedShopping)} title="A shopping list" body="A Groceries list with pantry items." />
          <Toggle checked={seedRecipes} onPress={() => setSeedRecipes(!seedRecipes)} title="Sample recipes" body="Three easy recipes for the meal plan." />
        </>
      )
      break
    default:
      body = (
        <View style={{ alignItems: 'center', gap: space.md }}>
          <View style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark-circle-outline" size={36} color={c.done} />
          </View>
          <Text variant="title" role="heading" style={{ textAlign: 'center' }}>
            Tuis is ready
          </Text>
          <Muted variant="body" style={{ textAlign: 'center' }}>{`${household.trim()} is ready. Open Tuis to see your chores.`}</Muted>
        </View>
      )
  }

  return (
    <View style={{ gap: space.lg }} testID="setup-wizard">
      <StepDots step={step} />
      {body}
      {error ? (
        <Text color={c.error} role="alert">
          {error}
        </Text>
      ) : null}
      {step === 0 && <Button label="Start" icon="arrow-forward" onPress={next} testID="setup-start" />}
      {step > 0 && step < 3 && (
        <Row>
          <Button label="Back" kind="secondary" onPress={back} />
          <Button label="Next" onPress={next} style={{ flex: 1 }} testID="setup-next" />
        </Row>
      )}
      {step === 3 && (
        <Row>
          <Button label="Back" kind="secondary" onPress={back} disabled={busy || started} />
          <Button label={error ? 'Try again' : 'Complete the setup'} onPress={finish} busy={busy} style={{ flex: 1 }} testID="setup-finish" />
        </Row>
      )}
      {step === 4 && <Button label="Open Tuis" icon="arrow-forward" onPress={() => onDone(progress.current.userId!, progress.current.householdId!)} testID="setup-done" />}
    </View>
  )
}
