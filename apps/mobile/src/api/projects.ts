// Projects: a plan that Claude pushes, and that the household ticks off. The
// types follow src/lib/projects.ts and the routes in
// src/app/api/households/[householdId]/projects of the Tuis server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useConnection, useTransport } from '@/lib/connection'
import { useHouseholdId, useIdentity } from '@/lib/identity'
import { openLink } from '@/lib/openLink'
import type { Transport } from './http'
import type { SuccessBody } from './types'

// ---------------------------------------------------------------- Types

import { withPlace, type ProjectStatus } from '@/lib/projects'

export { PROJECT_STATUSES, type ProjectStatus } from '@/lib/projects'
export type ItemKind = 'material' | 'equipment' | 'step' | 'question'
export type EquipmentSource = 'owned' | 'buy' | 'hire' | 'borrow'

export interface ProjectTotals {
  materials: number
  equipment: number
  total: number
  /** The cost of the ticked materials and equipment. */
  spent: number
  /** Materials and equipment with no price. */
  unpriced: number
  steps: number
  stepsDone: number
  openQuestions: number
}

export interface ProjectHeader {
  id: number
  householdId: number
  title: string
  summary: string | null
  status: ProjectStatus
  budget: number | null
  targetDate: string | null // yyyy-MM-dd
  /** Do not start before this date (yyyy-MM-dd). */
  startDate: string | null
  /** Calendar days from start to end. null: use estimatedDays. */
  durationDays: number | null
  /** The days from the times of the steps, or null when no step has a time. */
  estimatedDays: number | null
  /** The IDs of the projects that must be done first. */
  dependsOn: number[]
  notes: string | null
  /** The changes that the project makes to a site plan, or null. */
  site: ProjectSite | null
  /** The header fields that the household changed. A push keeps them. */
  edited: string[]
  /** The number of pushes. 0 for a project from the app with no plan yet. */
  version: number
  createdAt: string | null
  updatedAt: string | null
}

export interface ProjectSite {
  siteId: number
  add: { key: string; kind: string; name: string | null }[]
  remove: string[]
  /** When the household put the changes into the site plan. */
  appliedAt: string | null
}

export interface ChoresOutcome {
  created: { id: number; name: string; nextDue: string }[]
  skipped: string[]
}

export interface ChoresRequest {
  itemIds?: number[]
  startDate?: string
  spread?: boolean
  assignedTo?: number | null
}

export interface ProjectSummary extends ProjectHeader {
  totals: ProjectTotals
}

/**
 * A material, a piece of equipment, a step or an open question. The server
 * keeps them in one table. For a step, name is the title and section the
 * phase. For a question, name is the question, body the answer and done
 * means resolved.
 */
export interface ProjectItem {
  id: number
  kind: ItemKind
  key: string | null
  /** 'claude' for an item from a push, 'user' for an item from the app. */
  origin: 'claude' | 'user'
  section: string | null
  name: string
  body: string | null
  quantity: number | null
  unit: string | null
  unitPrice: number | null
  /** quantity × unitPrice. 0 for owned or borrowed equipment. null with no price. */
  cost: number | null
  supplier: string | null
  url: string | null
  priceDate: string | null
  source: EquipmentSource | null
  diagramKey: string | null
  duration: string | null
  vendorId: number | null
  edited: string[]
  done: boolean
  doneAt: string | null
  doneBy: number | null
  /** The item is not in the latest plan. It stays because the household used it. */
  dropped: boolean
  /** The household removed the item. */
  removed: boolean
}

export type ChartSpec =
  | { type: 'bar' | 'pie'; unit?: string; data: { label: string; value: number }[] }
  | { type: 'timeline'; items: { label: string; start: string; end: string }[] }

export interface ProjectDiagram {
  id: number
  key: string
  title: string
  kind: 'svg' | 'chart'
  svg?: string
  chart?: ChartSpec
  caption: string | null
}

export interface ProjectVersion {
  version: number
  note: string | null
  createdAt: string | null
}

export interface ProjectDetail extends ProjectHeader {
  materials: ProjectItem[]
  equipment: ProjectItem[]
  steps: ProjectItem[]
  questions: ProjectItem[]
  diagrams: ProjectDiagram[]
  totals: ProjectTotals
  versions: ProjectVersion[]
}

export interface PushOutcome {
  id: number
  version: number
  created: boolean
  kept: string[]
  dropped: string[]
  warnings: string[]
}

export interface ProjectHeaderEdit {
  title?: string
  summary?: string | null
  status?: ProjectStatus
  budget?: number | null
  targetDate?: string | null
  startDate?: string | null
  durationDays?: number | null
  dependsOn?: number[]
  notes?: string | null
}

export interface ItemFields {
  section?: string | null
  name?: string
  body?: string | null
  quantity?: number | null
  unit?: string | null
  unitPrice?: number | null
  supplier?: string | null
  url?: string | null
  priceDate?: string | null
  source?: EquipmentSource | null
  duration?: string | null
}

export interface ItemEdit extends ItemFields {
  done?: boolean
  userId?: number | null
  restore?: boolean
}

// ---------------------------------------------------------------- API

export function projectsApi(t: Transport) {
  const base = (hid: number) => `/api/households/${hid}/projects`
  return {
    list: (hid: number) => t<ProjectSummary[]>('GET', base(hid)).then((list) => list.map(withPlace)),
    get: (hid: number, id: number) => t<ProjectDetail>('GET', `${base(hid)}/${id}`).then(withPlace),
    create: (hid: number, body: { title: string; summary?: string | null }) => t<PushOutcome>('POST', base(hid), body),
    update: (hid: number, id: number, body: ProjectHeaderEdit) => t<ProjectDetail>('PATCH', `${base(hid)}/${id}`, body),
    remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/${id}`),
    addItem: (hid: number, id: number, body: ItemFields & { kind: ItemKind; name: string }) => t<ProjectDetail>('POST', `${base(hid)}/${id}/items`, body),
    updateItem: (hid: number, id: number, itemId: number, body: ItemEdit) => t<ProjectDetail>('PATCH', `${base(hid)}/${id}/items/${itemId}`, body),
    removeItem: (hid: number, id: number, itemId: number) => t<ProjectDetail>('DELETE', `${base(hid)}/${id}/items/${itemId}`),
    applySite: (hid: number, id: number) => t<{ siteId: number; added: string[]; removed: string[] }>('POST', `${base(hid)}/${id}/site`),
    /** The address works for 5 minutes, with no token. */
    pdf: (hid: number, id: number) => t<{ url: string; name: string }>('GET', `${base(hid)}/${id}/pdf`),
    chores: (hid: number, id: number, body: ChoresRequest) => t<ChoresOutcome>('POST', `${base(hid)}/${id}/chores`, body),
  }
}

export type ProjectsApi = ReturnType<typeof projectsApi>

function useProjectsApi() {
  const t = useTransport()
  return useMemo(() => projectsApi(t), [t])
}

export const projectKeys = {
  list: (hid: number) => ['projects', hid, 'list'] as const,
  one: (hid: number, id: number) => ['projects', hid, 'one', id] as const,
}

// ---------------------------------------------------------------- Hooks

export function useProjects() {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: projectKeys.list(hid), queryFn: () => api.list(hid), enabled: !!hid })
}

export function useProject(id: number | undefined) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: projectKeys.one(hid, id ?? 0), queryFn: () => api.get(hid, id!), enabled: !!hid && !!id })
}

/** The routes that change a project return the whole project. Put it in the cache at once. */
function useProjectMutation<V>(id: number, fn: (api: ProjectsApi, hid: number, vars: V) => Promise<ProjectDetail>) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (vars: V) => fn(api, hid, vars),
    onSuccess: (project) => client.setQueryData(projectKeys.one(hid, id), project),
    onSettled: () => client.invalidateQueries({ queryKey: projectKeys.list(hid) }),
  })
}

export function useCreateProject() {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { title: string; summary?: string | null }) => api.create(hid, body),
    onSettled: () => client.invalidateQueries({ queryKey: ['projects', hid] }),
  })
}

export function useUpdateProject(id: number) {
  return useProjectMutation(id, (api, hid, body: ProjectHeaderEdit) => api.update(hid, id, body))
}

export function useDeleteProject() {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.remove(hid, id),
    onSettled: () => client.invalidateQueries({ queryKey: ['projects', hid] }),
  })
}

export function useAddProjectItem(id: number) {
  return useProjectMutation(id, (api, hid, body: ItemFields & { kind: ItemKind; name: string }) => api.addItem(hid, id, body))
}

export function useUpdateProjectItem(id: number) {
  return useProjectMutation(id, (api, hid, { itemId, body }: { itemId: number; body: ItemEdit }) => api.updateItem(hid, id, itemId, body))
}

export function useRemoveProjectItem(id: number) {
  return useProjectMutation(id, (api, hid, itemId: number) => api.removeItem(hid, id, itemId))
}

/** Tick an item at once, and put it back if the server refuses. */
export function useTickProjectItem(id: number) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const { user } = useIdentity()
  const client = useQueryClient()
  const key = projectKeys.one(hid, id)
  return useMutation({
    mutationFn: ({ itemId, done }: { itemId: number; done: boolean }) => api.updateItem(hid, id, itemId, { done, userId: user?.id ?? null }),
    onMutate: async ({ itemId, done }) => {
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<ProjectDetail>(key)
      if (before) {
        const tick = (list: ProjectItem[]) => list.map((i) => (i.id === itemId ? { ...i, done } : i))
        client.setQueryData<ProjectDetail>(key, {
          ...before,
          materials: tick(before.materials),
          equipment: tick(before.equipment),
          steps: tick(before.steps),
          questions: tick(before.questions),
        })
      }
      return { before }
    },
    onError: (_e, _v, context) => {
      if (context?.before) client.setQueryData(key, context.before)
    },
    onSuccess: (project) => client.setQueryData(key, project),
    onSettled: () => client.invalidateQueries({ queryKey: projectKeys.list(hid) }),
  })
}

/** Put the changes of the project into its site plan. */
export function useApplyProjectSite(id: number) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.applySite(hid, id),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ['projects', hid] })
      client.invalidateQueries({ queryKey: ['sites', hid] })
    },
  })
}

/** Make the PDF of the project on the server and open it. The person prints it or saves it from there. */
export function useProjectPdf(id: number) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const { connection } = useConnection()
  return useMutation({
    mutationFn: () =>
      openLink(async () => {
        const { url } = await api.pdf(hid, id)
        return connection?.mode === 'server' && url.startsWith('/') ? `${connection.server}${url}` : url
      }),
  })
}

/** Make chores from the steps of the project. */
export function useProjectChores(id: number) {
  const api = useProjectsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: ChoresRequest) => api.chores(hid, id, body),
    onSettled: () => client.invalidateQueries(),
  })
}
