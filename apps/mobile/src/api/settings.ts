// Settings: people, households, members, access tokens, pairing codes,
// Google Calendar, the browser session and the first-run setup.
// The shapes come from src/app/api/{users,households,tokens,pair,calendar,session,setup}/**
// on the server.
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import type { Transport } from './http'
import type { CreatedBody, HouseholdMember, PairStartResponse, SessionStatusResponse, SuccessBody } from './types'

// ---------------------------------------------------------------- Types

/** A row of personal_access_tokens without the hash. scopes is a JSON text array. */
export interface AccessToken {
  id: number
  name: string
  scopes: string
  lastUsedAt: string | null
  expiresAt: string | null
  createdAt: string | null
}

export interface CreateTokenRequest {
  name: string
  scopes: string[]
  expiresAt?: string | null
}

/** POST /api/tokens. The token text comes back only once. */
export interface CreatedToken {
  id: number
  name: string
  token: string
  scopes: string[]
  expiresAt: string | null
}

export interface CalendarListItem {
  id: string
  summary: string
  primary?: boolean
}

/** GET /api/calendar/settings[?calendars=true] and PATCH /api/calendar/settings. */
export interface CalendarStatus {
  connected: boolean
  email?: string
  syncEnabled?: boolean | null
  calendarId?: string
  eventCount?: number
  lastUpdated?: string | null
  calendars?: CalendarListItem[]
}

export interface CalendarSyncResult {
  created: number
  updated: number
  deleted: number
  errors: string[]
}

export interface SetupRequest {
  seedChores: boolean
  seedShopping: boolean
  seedRecipes: boolean
  householdId: number
}

export interface SetupResponse {
  success: true
  results: string[]
}

// ---------------------------------------------------------------- Endpoints

export function settingsApi(t: Transport) {
  const h = (id: number) => `/api/households/${id}`
  return {
    users: {
      create: (body: { name: string; color: string }) => t<CreatedBody>('POST', '/api/users', body),
      update: (id: number, body: { name: string; color: string }) => t<SuccessBody>('PUT', `/api/users/${id}`, body),
      remove: (id: number) => t<SuccessBody>('DELETE', `/api/users/${id}`),
    },
    households: {
      create: (body: { name: string; userId?: number }) => t<CreatedBody>('POST', '/api/households', body),
      rename: (id: number, name: string) => t<SuccessBody>('PUT', h(id), { name }),
      remove: (id: number) => t<SuccessBody>('DELETE', h(id)),
      members: (id: number) => t<HouseholdMember[]>('GET', `${h(id)}/members`),
      addMember: (id: number, body: { userId: number; role: 'owner' | 'member' }) => t<SuccessBody>('POST', `${h(id)}/members`, body),
      removeMember: (id: number, userId: number) => t<SuccessBody>('DELETE', `${h(id)}/members?userId=${userId}`),
    },
    tokens: {
      list: () => t<AccessToken[]>('GET', '/api/tokens'),
      create: (body: CreateTokenRequest) => t<CreatedToken>('POST', '/api/tokens', body),
      remove: (id: number) => t<SuccessBody>('DELETE', `/api/tokens/${id}`),
    },
    pair: {
      start: () => t<PairStartResponse>('POST', '/api/pair/start', {}),
    },
    calendar: {
      status: (withCalendars = false) => t<CalendarStatus>('GET', `/api/calendar/settings${withCalendars ? '?calendars=true' : ''}`),
      update: (body: { syncEnabled?: boolean; calendarId?: string }) => t<CalendarStatus>('PATCH', '/api/calendar/settings', body),
      disconnect: () => t<SuccessBody>('DELETE', '/api/calendar/settings'),
      sync: () => t<CalendarSyncResult>('POST', '/api/calendar/sync', {}),
    },
    session: {
      status: () => t<SessionStatusResponse>('GET', '/api/session'),
      signIn: (password: string) => t<SuccessBody>('POST', '/api/session', { password }),
      signOut: () => t<SuccessBody>('DELETE', '/api/session'),
    },
    setup: {
      seed: (body: SetupRequest) => t<SetupResponse>('POST', '/api/setup', body),
    },
  }
}

export type SettingsApi = ReturnType<typeof settingsApi>

export function useSettingsApi(): SettingsApi {
  const t = useTransport()
  return useMemo(() => settingsApi(t), [t])
}

export const settingsKeys = {
  members: (hid: number) => ['households', 'members', hid] as const,
  tokens: ['tokens'] as const,
  calendar: (withCalendars: boolean) => ['calendar', withCalendars ? 'calendars' : 'status'] as const,
  session: ['session'] as const,
}

function useInvalidate() {
  const client = useQueryClient()
  return (...prefixes: QueryKey[]) => Promise.all(prefixes.map((queryKey) => client.invalidateQueries({ queryKey })))
}

// ---------------------------------------------------------------- People

export function useSavePerson() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, name, color }: { id: number | null; name: string; color: string }) => (id === null ? api.users.create({ name, color }) : api.users.update(id, { name, color })),
    // A colour or a name shows on members and chores too.
    onSettled: () => invalidate(['users'], ['households'], ['tasks']),
  })
}

export function useDeletePerson() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api.users.remove(id),
    onSettled: () => invalidate(['users'], ['households']),
  })
}

// ---------------------------------------------------------------- Households

export function useMembers(hid: number) {
  const api = useSettingsApi()
  return useQuery({ queryKey: settingsKeys.members(hid), queryFn: () => api.households.members(hid) })
}

export function useCreateHousehold() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { name: string; userId: number }) => api.households.create(body),
    onSettled: () => invalidate(['households']),
  })
}

export function useRenameHousehold() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => api.households.rename(id, name),
    onSettled: () => invalidate(['households']),
  })
}

export function useDeleteHousehold() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api.households.remove(id),
    onSettled: () => invalidate(['households'], ['tasks'], ['stats'], ['recent']),
  })
}

export function useAddMember(hid: number) {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: { userId: number; role: 'owner' | 'member' }) => api.households.addMember(hid, body),
    onSettled: () => invalidate(['households']),
  })
}

export function useRemoveMember(hid: number) {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (userId: number) => api.households.removeMember(hid, userId),
    onSettled: () => invalidate(['households']),
  })
}

// ---------------------------------------------------------------- Tokens

export function useTokens(enabled = true) {
  const api = useSettingsApi()
  return useQuery({ queryKey: settingsKeys.tokens, queryFn: api.tokens.list, enabled })
}

export function useCreateToken() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (body: CreateTokenRequest) => api.tokens.create(body),
    onSettled: () => invalidate(settingsKeys.tokens),
  })
}

export function useDeleteToken() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api.tokens.remove(id),
    onSettled: () => invalidate(settingsKeys.tokens),
  })
}

// ---------------------------------------------------------------- Pairing

export function useStartPairing() {
  const api = useSettingsApi()
  return useMutation({ mutationFn: () => api.pair.start() })
}

// ---------------------------------------------------------------- Calendar

export function useCalendarStatus(withCalendars: boolean, enabled = true) {
  const api = useSettingsApi()
  // Keep the status on screen while the calendar list loads.
  return useQuery({ queryKey: settingsKeys.calendar(withCalendars), queryFn: () => api.calendar.status(withCalendars), enabled, placeholderData: (previous) => previous })
}

export function useUpdateCalendar() {
  const api = useSettingsApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { syncEnabled?: boolean; calendarId?: string }) => api.calendar.update(body),
    onSuccess: (status) => {
      // PATCH answers with the status without the calendar list. Keep the list.
      for (const withCalendars of [false, true]) {
        client.setQueryData<CalendarStatus>(settingsKeys.calendar(withCalendars), (old) => (old ? { ...old, ...status } : old))
      }
    },
  })
}

export function useDisconnectCalendar() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: () => api.calendar.disconnect(),
    onSettled: () => invalidate(['calendar']),
  })
}

export function useSyncCalendar() {
  const api = useSettingsApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: () => api.calendar.sync(),
    onSettled: () => invalidate(['calendar']),
  })
}

// ---------------------------------------------------------------- Session

export function useSessionStatus(enabled: boolean) {
  const api = useSettingsApi()
  return useQuery({ queryKey: settingsKeys.session, queryFn: api.session.status, enabled })
}
