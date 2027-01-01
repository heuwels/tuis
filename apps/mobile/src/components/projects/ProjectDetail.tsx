import { Ionicons } from '@expo/vector-icons'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useShoppingLists, useAddItems } from '@/api/hooks'
import { useDeleteProject, useProject, useProjectPdf, useTickProjectItem, type ItemKind, type ProjectDetail as Project, type ProjectItem } from '@/api/projects'
import { longDate } from '@/components/appliances/warranty'
import { Pill, toneColors, type Tone } from '@/components/appliances/shared'
import { PieChart } from '@/components/charts'
import { confirm } from '@/components/chores/ChoreSheets'
import { money } from '@/components/quotes/money'
import { formatServerDate } from '@/components/settings/logic'
import { Button, Card, Checkbox, Chip, ChipRow, ErrorState, Loading, Muted, ProgressBar, Row, SectionHeader, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { bySection, costBySection, price, quantityText, shoppingItems, SOURCE_LABELS, statusLabel } from '@/lib/projects'
import { fonts, radius, space, useColors } from '@/lib/theme'
import { Diagram } from './Diagram'
import { ItemSheet } from './ItemSheet'
import { Markdown } from './Markdown'
import { EditProjectSheet } from './ProjectForm'
import { ChoresSheet } from './ChoresSheet'
import { ProjectSite } from './ProjectSite'
import { PlaceCard } from './Timeline'

type Tab = 'overview' | 'materials' | 'equipment' | 'method' | 'diagrams' | 'site' | 'questions'

export function statusTone(status: string): Tone {
  switch (status) {
    case 'in_progress':
      return 'warn'
    case 'done':
      return 'good'
    case 'ready':
      return 'info'
    default:
      return 'quiet'
  }
}

const exact = price

function ItemRow({ item, onTick, onPress, number }: { item: ProjectItem; onTick: () => void; onPress: () => void; number?: number }) {
  const c = useColors()
  const faded = item.dropped || item.removed
  const details =
    item.kind === 'material' || item.kind === 'equipment'
      ? [quantityText(item), item.kind === 'equipment' && item.source ? SOURCE_LABELS[item.source] : null, item.supplier].filter(Boolean).join(' · ')
      : item.kind === 'step'
        ? (item.duration ?? '')
        : (item.body ?? '')
  return (
    <Row style={{ alignItems: 'flex-start', gap: space.md, paddingVertical: space.sm, opacity: faded ? 0.55 : 1 }}>
      <View style={{ paddingTop: 2 }}>
        <Checkbox checked={item.done} onPress={onTick} label={item.kind === 'question' ? `Resolved: ${item.name}` : item.kind === 'step' ? `Done: ${item.name}` : `Got it: ${item.name}`} />
      </View>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Change ${item.name}`} style={{ flex: 1, gap: 2 }} testID={`project-item-${item.key ?? item.id}`}>
        <Row style={{ alignItems: 'flex-start', gap: space.sm }}>
          <Text style={{ flex: 1, textDecorationLine: item.done && item.kind !== 'question' ? 'line-through' : 'none', color: item.done ? c.muted : c.text }}>
            {number !== undefined ? <Text style={{ fontFamily: fonts.semibold }} color={c.accent}>{`${number}  `}</Text> : null}
            {item.name}
          </Text>
          {item.cost !== null && (item.kind === 'material' || item.kind === 'equipment') && (
            <Text variant="bodyStrong" color={item.cost === 0 ? c.muted : c.text}>
              {item.cost === 0 ? '—' : exact(item.cost)}
            </Text>
          )}
          {item.cost === null && (item.kind === 'material' || item.kind === 'equipment') && <Muted>No price</Muted>}
        </Row>
        {details ? <Muted numberOfLines={item.kind === 'question' ? undefined : 2}>{details}</Muted> : null}
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {item.origin === 'user' && <Pill label="Added by you" />}
          {item.origin === 'claude' && item.edited.length > 0 && <Pill label="Changed by you" icon="create-outline" />}
          {item.removed ? <Pill label="Removed" tone="bad" /> : item.dropped ? <Pill label="No longer in the plan" tone="warn" /> : null}
        </Row>
      </Pressable>
    </Row>
  )
}

function ItemList({ items, onTick, onOpen, numbered }: { items: ProjectItem[]; onTick: (i: ProjectItem) => void; onOpen: (i: ProjectItem) => void; numbered?: boolean }) {
  const c = useColors()
  const live = items.filter((i) => !i.dropped && !i.removed)
  const gone = items.filter((i) => i.dropped || i.removed)
  let n = 0
  return (
    <View>
      {bySection(live).map((group, gi) => (
        <View key={gi} style={{ marginTop: gi ? space.md : 0 }}>
          {group.title && (
            <Text variant="label" color={c.muted} style={{ marginBottom: space.xs }}>
              {group.title.toUpperCase()}
            </Text>
          )}
          {group.items.map((item) => (
            <ItemRow key={item.id} item={item} number={numbered ? ++n : undefined} onTick={() => onTick(item)} onPress={() => onOpen(item)} />
          ))}
        </View>
      ))}
      {gone.length > 0 && (
        <View style={{ marginTop: space.lg }}>
          <Text variant="label" color={c.muted} style={{ marginBottom: space.xs }}>
            NOT IN THE PLAN
          </Text>
          {gone.map((item) => (
            <ItemRow key={item.id} item={item} onTick={() => onTick(item)} onPress={() => onOpen(item)} />
          ))}
        </View>
      )}
    </View>
  )
}

function StepList({ project, onTick, onOpen }: { project: Project; onTick: (i: ProjectItem) => void; onOpen: (i: ProjectItem) => void }) {
  const c = useColors()
  const diagrams = new Map(project.diagrams.map((d) => [d.key, d]))
  const live = project.steps.filter((s) => !s.dropped && !s.removed)
  const gone = project.steps.filter((s) => s.dropped || s.removed)
  let n = 0
  return (
    <View style={{ gap: space.sm }}>
      {bySection(live).map((group, gi) => (
        <View key={gi} style={{ gap: space.sm, marginTop: gi ? space.md : 0 }}>
          {group.title && (
            <Text variant="label" color={c.muted}>
              {group.title.toUpperCase()}
            </Text>
          )}
          {group.items.map((step) => {
            const diagram = step.diagramKey ? diagrams.get(step.diagramKey) : undefined
            return (
              <Card key={step.id} style={{ gap: space.sm }}>
                <ItemRow item={step} number={++n} onTick={() => onTick(step)} onPress={() => onOpen(step)} />
                {step.body ? <Markdown source={step.body} muted /> : null}
                {diagram && <Diagram diagram={diagram} />}
              </Card>
            )
          })}
        </View>
      ))}
      {gone.length > 0 && <ItemList items={gone} onTick={onTick} onOpen={onOpen} />}
    </View>
  )
}

function ShoppingSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const c = useColors()
  const lists = useShoppingLists()
  const addItems = useAddItems()
  const { materials, equipment, chosen: toBuy } = useMemo(() => shoppingItems(project), [project])
  const rows = [...materials, ...equipment]
  const [chosen, setChosen] = useState<Set<number>>(() => new Set(toBuy))
  const [pickedList, setListId] = useState<number | null>(null)
  const listId = pickedList ?? lists.data?.[0]?.id ?? null
  const toggle = (id: number) =>
    setChosen((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const submit = () =>
    listId &&
    addItems.mutate(
      { listId, items: rows.filter((r) => chosen.has(r.id)).map((r) => ({ name: r.name, quantity: quantityText(r) || null })) },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
      },
    )
  const row = (r: ProjectItem) => (
    <Row key={r.id} style={{ gap: space.md }}>
      <Checkbox checked={chosen.has(r.id)} onPress={() => toggle(r.id)} label={r.name} />
      <Text style={{ flex: 1 }} onPress={() => toggle(r.id)}>
        {r.name}
      </Text>
      <Muted>{[r.source === 'hire' || r.source === 'borrow' ? SOURCE_LABELS[r.source] : null, quantityText(r)].filter(Boolean).join(' · ')}</Muted>
    </Row>
  )
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add to shopping"
      footer={<Button label={`Add ${chosen.size} ${chosen.size === 1 ? 'item' : 'items'}`} icon="cart-outline" onPress={submit} disabled={!chosen.size || !listId} busy={addItems.isPending} testID="project-shopping-add" />}>
      <Muted>Everything you still need.</Muted>
      <Row style={{ flexWrap: 'wrap' }}>
        {(lists.data ?? []).map((l) => (
          <Chip key={l.id} label={l.name} color={l.color ?? undefined} selected={listId === l.id} onPress={() => setListId(l.id)} />
        ))}
      </Row>
      {lists.data?.length === 0 && <Muted>Make a shopping list first.</Muted>}
      {rows.length === 0 ? (
        <Muted>You have everything for this project.</Muted>
      ) : (
        <>
          {materials.length > 0 && <SectionHeader title="Materials" />}
          {materials.map(row)}
          {equipment.length > 0 && <SectionHeader title="Equipment" />}
          {equipment.map(row)}
        </>
      )}
      {addItems.error && <Muted style={{ color: c.error }}>{addItems.error.message}</Muted>}
    </Sheet>
  )
}

function CostCard({ project }: { project: Project }) {
  const c = useColors()
  const t = project.totals
  const over = project.budget !== null && t.total > project.budget
  return (
    <Card style={{ backgroundColor: c.surface2, gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <View>
          <Muted>Estimated cost</Muted>
          <Text variant="title" style={{ fontSize: 30, lineHeight: 36 }} testID="project-total">
            {money(t.total)}
          </Text>
        </View>
        {project.budget !== null && (
          <View style={{ alignItems: 'flex-end' }}>
            <Muted>Budget</Muted>
            <Text variant="bodyStrong" color={over ? toneColors(c, 'bad').fg : c.text}>
              {money(project.budget)}
            </Text>
          </View>
        )}
      </Row>
      {project.budget !== null && <ProgressBar value={project.budget ? t.total / project.budget : 1} color={over ? c.late : c.accent} />}
      <Muted>
        {[
          over ? `${money(t.total - project.budget!)} over the budget` : project.budget !== null ? `${money(project.budget - t.total)} under the budget` : null,
          t.spent > 0 ? `${money(t.spent)} bought` : null,
          t.unpriced > 0 ? `${t.unpriced} ${t.unpriced === 1 ? 'item' : 'items'} with no price` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Muted>
      {t.steps > 0 && (
        <View style={{ gap: space.xs, marginTop: space.xs }}>
          <Muted>{`${t.stepsDone} of ${t.steps} steps done`}</Muted>
          <ProgressBar value={t.stepsDone / t.steps} />
        </View>
      )}
    </Card>
  )
}

export function ProjectDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const c = useColors()
  const project = useProject(id)
  const tick = useTickProjectItem(id)
  const remove = useDeleteProject()
  const pdf = useProjectPdf(id)
  const [tab, setTab] = useState<Tab>('overview')
  const [editing, setEditing] = useState(false)
  const [shopping, setShopping] = useState(false)
  const [chores, setChores] = useState(false)
  const [sheet, setSheet] = useState<{ kind: ItemKind; item?: ProjectItem } | null>(null)

  if (project.isPending) return <Loading />
  if (project.isError) return <ErrorState error={project.error} onRetry={() => project.refetch()} />
  const p = project.data
  const t = p.totals
  const count = (list: ProjectItem[]) => list.filter((i) => !i.dropped && !i.removed).length
  const onTick = (item: ProjectItem) => {
    haptics.tap()
    tick.mutate({ itemId: item.id, done: !item.done })
  }
  const onOpen = (item: ProjectItem) => setSheet({ kind: item.kind, item })
  const costs = costBySection([...p.materials, ...p.equipment])
  const empty = p.materials.length + p.equipment.length + p.steps.length + p.questions.length + p.diagrams.length === 0

  const tabs: [Tab, string][] = [
    ['overview', 'Overview'],
    ['materials', `Materials · ${count(p.materials)}`],
    ['equipment', `Equipment · ${count(p.equipment)}`],
    ['method', `Method · ${count(p.steps)}`],
    ['diagrams', `Diagrams · ${p.diagrams.length}`],
    ...(p.site ? [['site', 'Site plan'] as [Tab, string]] : []),
    ['questions', `Questions · ${t.openQuestions}`],
  ]

  const addButton = (kind: ItemKind, label: string) => <Button label={label} kind="secondary" icon="add" onPress={() => setSheet({ kind })} testID={`project-add-${kind}`} />

  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <Text variant="title" accessibilityRole="header">
          {p.title}
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          <Pill label={statusLabel(p.status)} tone={statusTone(p.status)} />
          {p.targetDate && <Pill label={`Finish by ${longDate(p.targetDate)}`} icon="flag-outline" />}
          {p.version > 0 && <Pill label={`Plan version ${p.version}`} icon="sparkles-outline" />}
        </Row>
      </View>

      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setEditing(true)} testID="project-edit" />
        <Button label="Add to shopping" kind="secondary" icon="cart-outline" onPress={() => setShopping(true)} disabled={count(p.materials) + count(p.equipment) === 0} testID="project-shopping" />
        <Button label="Export to PDF" kind="secondary" icon="document-text-outline" onPress={() => pdf.mutate()} busy={pdf.isPending} testID="project-pdf" />
        <Button
          label="Delete"
          kind="ghost"
          icon="trash-outline"
          onPress={async () => {
            if (await confirm(`Delete "${p.title}"?`, 'This deletes the plan, the ticks and the history. You cannot undo this.', 'Delete')) remove.mutate(p.id, { onSuccess: onDeleted })
          }}
        />
      </Row>
      {pdf.error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {pdf.error.message}
        </Muted>
      ) : null}

      <CostCard project={p} />
      <PlaceCard id={p.id} />

      <ChipRow>
        {tabs.map(([key, label]) => (
          <Chip key={key} label={label} selected={tab === key} onPress={() => setTab(key)} />
        ))}
      </ChipRow>

      {tab === 'overview' && (
        <View style={{ gap: space.lg }}>
          {empty && (
            <Card style={{ gap: space.xs, borderColor: c.accent }}>
              <Row>
                <Ionicons name="sparkles-outline" size={18} color={c.accent} />
                <Text variant="bodyStrong">Plan it with Claude</Text>
              </Row>
              <Muted>{`Connect Claude to the Tuis MCP server and use the plan-project prompt. Claude asks about the details, then fills in the materials, the method and the diagrams for "${p.title}".`}</Muted>
            </Card>
          )}
          {p.summary ? <Markdown source={p.summary} /> : null}
          {costs.length > 0 && (
            <View style={{ gap: space.sm }}>
              <SectionHeader title="Where the money goes" />
              <PieChart data={costs} format={(n) => money(n)} accessibilityLabel="Cost by group" />
            </View>
          )}
          {t.openQuestions > 0 && (
            <View style={{ gap: space.xs }}>
              <SectionHeader title="Still to decide" count={t.openQuestions} />
              {p.questions
                .filter((q) => !q.done && !q.dropped && !q.removed)
                .map((q) => (
                  <Row key={q.id} style={{ alignItems: 'flex-start' }}>
                    <Ionicons name="help-circle-outline" size={18} color={c.today} style={{ marginTop: 2 }} />
                    <Text style={{ flex: 1 }} onPress={() => onOpen(q)}>
                      {q.name}
                    </Text>
                  </Row>
                ))}
            </View>
          )}
          {p.notes ? (
            <View style={{ gap: space.xs }}>
              <SectionHeader title="Your notes" />
              <Markdown source={p.notes} muted />
            </View>
          ) : null}
          {p.versions.length > 0 && (
            <View style={{ gap: space.xs }}>
              <SectionHeader title="Plan history" />
              {[...p.versions].reverse().map((v) => (
                <Muted key={v.version}>{[`Version ${v.version}`, formatServerDate(v.createdAt), v.note].filter(Boolean).join(' · ')}</Muted>
              ))}
            </View>
          )}
        </View>
      )}

      {tab === 'materials' && (
        <View style={{ gap: space.md }}>
          {p.materials.length === 0 ? <Muted>No materials yet.</Muted> : <ItemList items={p.materials} onTick={onTick} onOpen={onOpen} />}
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {addButton('material', 'Add a material')}
            {t.materials > 0 && <Text variant="bodyStrong">{`Materials ${exact(t.materials)}`}</Text>}
          </Row>
        </View>
      )}

      {tab === 'equipment' && (
        <View style={{ gap: space.md }}>
          {p.equipment.length === 0 ? <Muted>No equipment yet.</Muted> : <ItemList items={p.equipment} onTick={onTick} onOpen={onOpen} />}
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {addButton('equipment', 'Add equipment')}
            {t.equipment > 0 && <Text variant="bodyStrong">{`To buy or hire ${exact(t.equipment)}`}</Text>}
          </Row>
        </View>
      )}

      {tab === 'method' && (
        <View style={{ gap: space.md }}>
          {p.steps.length === 0 ? <Muted>No steps yet.</Muted> : <StepList project={p} onTick={onTick} onOpen={onOpen} />}
          <Row style={{ flexWrap: 'wrap' }}>
            {addButton('step', 'Add a step')}
            {t.steps > t.stepsDone && <Button label="Make chores" kind="secondary" icon="checkmark-circle-outline" onPress={() => setChores(true)} testID="project-chores" />}
          </Row>
        </View>
      )}

      {tab === 'diagrams' && (
        <View style={{ gap: space.xl }}>
          {p.diagrams.length === 0 && costs.length === 0 && <Muted>No diagrams yet.</Muted>}
          {p.diagrams.map((d) => (
            <Diagram key={d.id} diagram={d} />
          ))}
        </View>
      )}

      {tab === 'site' && p.site && <ProjectSite project={p} />}

      {tab === 'questions' && (
        <View style={{ gap: space.md }}>
          {p.questions.length === 0 ? <Muted>No open questions.</Muted> : <ItemList items={p.questions} onTick={onTick} onOpen={onOpen} />}
          <Row>{addButton('question', 'Add a question')}</Row>
        </View>
      )}

      <View style={{ height: space.lg, borderRadius: radius.sm }} />
      <EditProjectSheet key={editing ? 'edit' : 'closed'} open={editing} onClose={() => setEditing(false)} project={p} />
      <ShoppingSheet key={shopping ? 'shop' : 'closed'} open={shopping} onClose={() => setShopping(false)} project={p} />
      <ChoresSheet key={chores ? 'chores' : 'closed'} open={chores} onClose={() => setChores(false)} project={p} />
      {sheet && <ItemSheet key={sheet.item?.id ?? `new-${sheet.kind}`} open onClose={() => setSheet(null)} projectId={p.id} kind={sheet.kind} item={sheet.item} />}
    </View>
  )
}
