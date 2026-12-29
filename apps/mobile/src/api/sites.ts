// The site plan: the land and the house as shapes in millimetres. Claude
// draws it with the MCP tools. The app shows it, and changes the names, the
// notes and the places. The types follow src/lib/site of the Tuis server and the routes in
// src/app/api/households/[householdId]/sites.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import { useHouseholdId } from '@/lib/identity'
import type { Accuracy, Feature, Metrics, Point } from '@/lib/site/geometry'
import type { Placement } from '@/lib/site/placement'
import type { Transport } from './http'
import type { SuccessBody } from './types'

export type { Accuracy, Feature, FeatureKind, Geometry, Metrics } from '@/lib/site/geometry'

export interface Backdrop {
  key: string
  url: string
  x: number
  y: number
  mmPerPx: number
  widthPx: number
  heightPx: number
  rotation: number
  opacity: number
}

export interface SiteSummary {
  id: number
  householdId: number
  propertyId: number | null
  name: string
  northDeg: number | null
  backdrop: Backdrop | null
  features: number
  createdAt: string | null
  updatedAt: string | null
}

export interface SiteFeature extends Feature {
  metrics: Metrics
}

export interface SiteDetail extends Omit<SiteSummary, 'features'> {
  features: SiteFeature[]
}

export interface SiteDrawing {
  svg: string
  width: number
  height: number
}

export interface HistoryEntry {
  id: number
  reason: string
  createdAt: string | null
  features: number
}

export interface FeatureEdit {
  name?: string | null
  notes?: string | null
  accuracy?: Accuracy
  /** Move it by [dx, dy] in millimetres, with the features inside it. */
  move?: Point
}

/** A new photo, or a new place for the photo. The server keeps the fields that are left out. */
export interface BackdropEdit extends Partial<Placement> {
  imageBase64?: string
}

export interface DrawOptions {
  project?: number | null
  backdrop?: boolean
  /** Outlines over the photo, labelled with the feature keys. */
  outline?: boolean
  /** The zoom of the viewer: text and lines keep their size on the screen. */
  zoom?: number
}

export function sitesApi(t: Transport) {
  const base = (hid: number) => `/api/households/${hid}/sites`
  return {
    list: (hid: number) => t<SiteSummary[]>('GET', base(hid)),
    get: (hid: number, id: number) => t<SiteDetail>('GET', `${base(hid)}/${id}`),
    create: (hid: number, body: { name: string; northDeg?: number | null }) => t<SiteDetail>('POST', base(hid), body),
    rename: (hid: number, id: number, body: { name?: string; northDeg?: number | null }) => t<{ site: SiteDetail }>('PATCH', `${base(hid)}/${id}`, body),
    remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/${id}`),
    draw: (hid: number, id: number, o: DrawOptions) => {
      const q = new URLSearchParams()
      if (o.project) q.set('project', String(o.project))
      if (o.backdrop) q.set('backdrop', '1')
      if (o.outline) q.set('outline', '1')
      if (o.zoom && o.zoom !== 1) q.set('zoom', String(o.zoom))
      const qs = q.toString()
      return t<SiteDrawing>('GET', `${base(hid)}/${id}/render${qs ? `?${qs}` : ''}`)
    },
    updateFeature: (hid: number, id: number, key: string, body: FeatureEdit) => t<Feature>('PATCH', `${base(hid)}/${id}/features/${encodeURIComponent(key)}`, body),
    removeFeature: (hid: number, id: number, key: string) => t<{ deleted: string[] }>('DELETE', `${base(hid)}/${id}/features/${encodeURIComponent(key)}?withDependents=1`),
    setBackdrop: (hid: number, id: number, body: BackdropEdit) => t<Omit<Backdrop, 'url'>>('PUT', `${base(hid)}/${id}/backdrop`, body),
    clearBackdrop: (hid: number, id: number) => t<true>('DELETE', `${base(hid)}/${id}/backdrop`),
    history: (hid: number, id: number) => t<HistoryEntry[]>('GET', `${base(hid)}/${id}/history`),
    restore: (hid: number, id: number, historyId: number) => t<{ features: number }>('POST', `${base(hid)}/${id}/history/${historyId}`),
  }
}

export type SitesApi = ReturnType<typeof sitesApi>

function useSitesApi() {
  const t = useTransport()
  return useMemo(() => sitesApi(t), [t])
}

export const siteKeys = {
  all: (hid: number) => ['sites', hid] as const,
  list: (hid: number) => ['sites', hid, 'list'] as const,
  one: (hid: number, id: number) => ['sites', hid, 'one', id] as const,
  drawing: (hid: number, id: number, o: DrawOptions) => ['sites', hid, 'drawing', id, o.project ?? 0, !!o.backdrop, !!o.outline, o.zoom ?? 1] as const,
  history: (hid: number, id: number) => ['sites', hid, 'history', id] as const,
}

export function useSites() {
  const api = useSitesApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: siteKeys.list(hid), queryFn: () => api.list(hid), enabled: !!hid })
}

export function useSite(id: number | null | undefined) {
  const api = useSitesApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: siteKeys.one(hid, id ?? 0), queryFn: () => api.get(hid, id!), enabled: !!hid && !!id })
}

export function useSiteDrawing(id: number | null | undefined, o: DrawOptions = {}) {
  const api = useSitesApi()
  const hid = useHouseholdId()
  // Keep the last drawing on the screen while the next zoom level loads.
  return useQuery({ queryKey: siteKeys.drawing(hid, id ?? 0, o), queryFn: () => api.draw(hid, id!, o), enabled: !!hid && !!id, placeholderData: keepPreviousData })
}

export function useSiteHistory(id: number, enabled: boolean) {
  const api = useSitesApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: siteKeys.history(hid, id), queryFn: () => api.history(hid, id), enabled: !!hid && enabled })
}

/** A change to a site: refetch everything about the sites of the household. */
function useSiteMutation<V, R>(fn: (api: SitesApi, hid: number, vars: V) => Promise<R>) {
  const api = useSitesApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (vars: V) => fn(api, hid, vars),
    onSettled: () => client.invalidateQueries({ queryKey: siteKeys.all(hid) }),
  })
}

export const useCreateSite = () => useSiteMutation((api, hid, body: { name: string; northDeg?: number | null }) => api.create(hid, body))
export const useRenameSite = (id: number) => useSiteMutation((api, hid, body: { name?: string; northDeg?: number | null }) => api.rename(hid, id, body))
export const useDeleteSite = () => useSiteMutation((api, hid, id: number) => api.remove(hid, id))
export const useUpdateFeature = (id: number) => useSiteMutation((api, hid, { key, body }: { key: string; body: FeatureEdit }) => api.updateFeature(hid, id, key, body))
export const useRemoveFeature = (id: number) => useSiteMutation((api, hid, key: string) => api.removeFeature(hid, id, key))
export const useSetBackdrop = (id: number) => useSiteMutation((api, hid, body: BackdropEdit) => api.setBackdrop(hid, id, body))
export const useClearBackdrop = (id: number) => useSiteMutation((api, hid) => api.clearBackdrop(hid, id))
export const useRestoreSite = (id: number) => useSiteMutation((api, hid, historyId: number) => api.restore(hid, id, historyId))
