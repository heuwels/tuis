import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import type { Media, TitleMatch } from '@/components/together/media'
import { ApiError, type Transport } from './http'

// ════════════════════════════════════════════════════════════════════════════
// Activities ("Together" before: things a couple wants to do together)
// GLOBAL: not household-scoped. Table `activities` in src/lib/db/schema.ts.
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET    /api/together?status=&category=&q=   200 Activity[] ordered by updatedAt DESC. q = title LIKE.
 * POST   /api/together                         201 { success, id } | 400 "Title and category are required"
 *   QUIRK: POST ignores completedDate, rating and review. The app sends a PUT after the POST to keep them.
 * GET    /api/together/:id                     200 Activity | 404 "Activity not found"
 * PUT    /api/together/:id                     200 { success } | 404. A full replace: a missing field becomes
 *   null (status -> "wishlist", priority -> "medium"), so always send every field.
 *   tags: send an array. The server stores JSON.stringify(tags).
 * DELETE /api/together/:id                     200 { success } | 404
 * GET    /api/together/export?format=json|csv|markdown
 *   json -> ActivityExport (tags parsed to an array). csv and markdown are not JSON: the app makes them itself.
 * POST   /api/together/import  body ActivityExport | ImportActivity[]
 *   201 { success, imported } | 400 "Invalid format..." | "No activities to import" |
 *   { error: "Validation failed", details: string[] }
 * GET    /api/together/titles?q=               200 { configured, results: TitleMatch[] } from TMDB.
 *   configured is false when the server has no TMDB key. An older server answers 404.
 * GET    /api/together/titles/:type/:id        200 Media | 404. type = movie | tv
 *
 * media: the film data. POST and PUT take an object or null. GET gives JSON text. PUT keeps the value when
 *   the body has no such field.
 */

export interface Activity {
  id: number
  title: string
  category: string
  imageUrl: string | null
  notes: string | null
  status: string
  completedDate: string | null // yyyy-MM-dd
  rating: number | null // 1-5
  url: string | null
  location: string | null
  estimatedCost: string | null
  duration: string | null
  season: string | null
  priority: string | null
  tags: string | null // a JSON array as text
  review: string | null
  /** The film data as JSON text. An older server does not send it. */
  media?: string | null
  createdAt: string | null
  updatedAt: string | null
}

/** The body of POST and PUT. */
export interface ActivityInput {
  title: string
  category: string
  imageUrl: string | null
  notes: string | null
  status: string
  url: string | null
  location: string | null
  estimatedCost: string | null
  duration: string | null
  season: string | null
  priority: string
  completedDate: string | null
  rating: number | null
  review: string | null
  tags?: string[] | null
  /** Leave it out to keep the value on the server. */
  media?: Media | null
}

export type ImportActivity = Partial<Omit<ActivityInput, 'tags'>> & { title: string; category: string; tags?: string[] | string | null }

export interface ActivityExport {
  exportedAt: string
  version: string
  activities: (Omit<Activity, 'tags' | 'media'> & { tags: string[] | null; media?: Media | null })[]
}

export interface TitleSearch {
  configured: boolean
  results: TitleMatch[]
}

export interface ActivityFilters {
  status?: string | null
  category?: string | null
  q?: string | null
}

function query(filters: ActivityFilters): string {
  const params = new URLSearchParams()
  if (filters.status) params.set('status', filters.status)
  if (filters.category) params.set('category', filters.category)
  if (filters.q?.trim()) params.set('q', filters.q.trim())
  const s = params.toString()
  return s ? `?${s}` : ''
}

export function togetherApi(t: Transport) {
  return {
    list: (filters: ActivityFilters = {}) => t<Activity[]>('GET', `/api/together${query(filters)}`),
    get: (id: number) => t<Activity>('GET', `/api/together/${id}`),
    create: (input: ActivityInput) => t<{ success: true; id: number }>('POST', '/api/together', input),
    update: (id: number, input: ActivityInput) => t<{ success: true }>('PUT', `/api/together/${id}`, input),
    remove: (id: number) => t<{ success: true }>('DELETE', `/api/together/${id}`),
    exportJson: () => t<ActivityExport>('GET', '/api/together/export?format=json'),
    titles: (q: string) => t<TitleSearch>('GET', `/api/together/titles?q=${encodeURIComponent(q)}`),
    title: (type: string, id: number) => t<Media>('GET', `/api/together/titles/${type}/${id}`),
    import: (data: unknown) => t<{ success: true; imported: number }>('POST', '/api/together/import', data),
  }
}

export function useTogetherApi() {
  const t = useTransport()
  return useMemo(() => togetherApi(t), [t])
}

export const togetherKeys = {
  all: ['together'] as const,
  list: (f: ActivityFilters) => ['together', 'list', f.status ?? '', f.category ?? '', f.q?.trim() ?? ''] as const,
  one: (id: number) => ['together', 'one', id] as const,
  // Not under 'together': a save must not repeat the search.
  titles: (q: string) => ['titles', q.toLowerCase()] as const,
}

export function useActivities(filters: ActivityFilters = {}) {
  const api = useTogetherApi()
  return useQuery({ queryKey: togetherKeys.list(filters), queryFn: () => api.list(filters) })
}

export function useActivity(id: number) {
  const api = useTogetherApi()
  return useQuery({ queryKey: togetherKeys.one(id), queryFn: () => api.get(id), enabled: id > 0 })
}

function useInvalidateTogether() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: togetherKeys.all })
}

/** Create or update an activity. Returns the ID. */
export function useSaveActivity() {
  const api = useTogetherApi()
  const invalidate = useInvalidateTogether()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: number; input: ActivityInput }) => {
      if (id) {
        await api.update(id, input)
        return id
      }
      const res = await api.create(input)
      // POST does not store the completion details. PUT stores them.
      if (input.completedDate || input.rating || input.review) await api.update(res.id, input)
      return res.id
    },
    onSettled: invalidate,
  })
}

export function useDeleteActivity() {
  const api = useTogetherApi()
  const invalidate = useInvalidateTogether()
  return useMutation({ mutationFn: (id: number) => api.remove(id), onSettled: invalidate })
}

export function useImportActivities() {
  const api = useTogetherApi()
  const invalidate = useInvalidateTogether()
  return useMutation({ mutationFn: (data: unknown) => api.import(data), onSettled: invalidate })
}

/** Find films and shows by name. `missing` is true when the server is too old for it. */
export function useTitleSearch(q: string, enabled: boolean) {
  const api = useTogetherApi()
  const query = useQuery({
    queryKey: togetherKeys.titles(q),
    queryFn: () => api.titles(q),
    enabled: enabled && q.length >= 2,
    placeholderData: (previous) => previous,
    staleTime: 10 * 60_000,
  })
  return { ...query, missing: query.error instanceof ApiError && query.error.status === 404 }
}

/** Get the full facts of a match. */
export function useTitleDetails() {
  const api = useTogetherApi()
  return useMutation({ mutationFn: (match: Pick<TitleMatch, 'type' | 'id'>) => api.title(match.type, match.id) })
}
