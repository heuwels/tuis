// Contacts: the address book of the household. The types follow
// src/lib/contacts.ts of the Tuis server and the routes in
// src/app/api/households/[householdId]/contacts.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useConnection, useTransport } from '@/lib/connection'
import { useHouseholdId } from '@/lib/identity'
import { openContactFile } from '@/lib/contactFile'
import type { CardContact, PhoneBook } from '@/lib/vcard'
import type { Transport } from './http'
import type { SuccessBody } from './types'

export interface Contact extends CardContact {
  id: number
  householdId: number
  createdAt: string | null
  updatedAt: string | null
}

/** PATCH changes only the fields that it gets. */
export type ContactFields = Partial<CardContact>

/** One contact, one group, or everyone. */
export interface ExportChoice {
  id?: number
  group?: string
}

/** GET /api/households/:hid/contacts/export. The address works for 5 minutes, with no token. */
export interface ContactExport {
  url: string
  name: string
  count: number
}

export function contactsApi(t: Transport) {
  const base = (hid: number) => `/api/households/${hid}/contacts`
  return {
    list: (hid: number) => t<Contact[]>('GET', base(hid)),
    create: (hid: number, body: ContactFields) => t<Contact>('POST', base(hid), body),
    update: (hid: number, id: number, body: ContactFields) => t<Contact>('PATCH', `${base(hid)}/${id}`, body),
    remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/${id}`),
    export: (hid: number, book: PhoneBook, { id, group }: ExportChoice) =>
      t<ContactExport>('GET', `${base(hid)}/export?for=${book}${id ? `&id=${id}` : ''}${group ? `&group=${encodeURIComponent(group)}` : ''}`),
  }
}

function useContactsApi() {
  const t = useTransport()
  return useMemo(() => contactsApi(t), [t])
}

export const contactKeys = { list: (hid: number) => ['contacts', hid] as const }

export function useContacts() {
  const api = useContactsApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: contactKeys.list(hid), queryFn: () => api.list(hid), enabled: !!hid })
}

export function useSaveContact() {
  const api = useContactsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: ContactFields }) => (id ? api.update(hid, id, body) : api.create(hid, body)),
    onSettled: () => client.invalidateQueries({ queryKey: contactKeys.list(hid) }),
  })
}

export function useDeleteContact() {
  const api = useContactsApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({ mutationFn: (id: number) => api.remove(hid, id), onSettled: () => client.invalidateQueries({ queryKey: contactKeys.list(hid) }) })
}

/** Get the contact file from the server and give it to the phone. */
export function useExportContacts() {
  const api = useContactsApi()
  const hid = useHouseholdId()
  const { connection } = useConnection()
  return useMutation({
    mutationFn: async ({ book, choice }: { book: PhoneBook; choice: ExportChoice }) => {
      const file = await api.export(hid, book, choice)
      const url = connection?.mode === 'server' && file.url.startsWith('/') ? `${connection.server}${file.url}` : file.url
      await openContactFile(url, file.name)
      return file
    },
  })
}
