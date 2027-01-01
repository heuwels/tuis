import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, type ContactRow } from "@/lib/db/schema";
import { CONTACT_LABELS, contactName, validBirthday, type CardContact, type ContactEntry } from "@/lib/vcard";

// Contacts: the address book of the household. The businesses that do work on
// the house are in Vendors.

type Result<T> = { ok: T } | { error: string };

const TEXT_FIELDS = { firstName: 100, lastName: 100, organisation: 100, group: 50, street: 200, suburb: 100, state: 50, postcode: 20, country: 60, birthday: 10, notes: 5000 } as const;
const LISTS = { phones: 50, emails: 254 } as const;
const MAX_ENTRIES = 10;

export interface Contact extends CardContact {
  id: number;
  householdId: number;
  createdAt: string | null;
  updatedAt: string | null;
}

function parseEntries(value: unknown, field: string, max: number): Result<ContactEntry[]> {
  if (value === null) return { ok: [] };
  if (!Array.isArray(value)) return { error: `${field} must be a list` };
  const out: ContactEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || typeof item.value !== "string") return { error: `each item in ${field} must have a value` };
    const label = item.label ?? "other";
    if (!CONTACT_LABELS.includes(label)) return { error: `the label in ${field} must be one of: ${CONTACT_LABELS.join(", ")}` };
    const text = item.value.trim();
    if (!text) continue;
    if (text.length > max) return { error: `each value in ${field} can have ${max} characters at most` };
    out.push({ label, value: text });
  }
  return out.length > MAX_ENTRIES ? { error: `${field} can have ${MAX_ENTRIES} items at most` } : { ok: out };
}

/** Check a contact. Only the fields in the body change. `current` is the contact before a change. */
export function parseContact(body: Record<string, unknown>, current?: Contact): Result<Partial<CardContact>> {
  const out: Partial<CardContact> = {};
  for (const [field, max] of Object.entries(TEXT_FIELDS) as [keyof typeof TEXT_FIELDS, number][]) {
    const v = body[field];
    if (v === undefined) continue;
    if (v !== null && typeof v !== "string") return { error: `${field} must be text` };
    const s = v?.trim() ?? "";
    if (s.length > max) return { error: `${field} can have ${max} characters at most` };
    out[field] = s || null;
  }
  for (const [field, max] of Object.entries(LISTS) as [keyof typeof LISTS, number][]) {
    if (body[field] === undefined) continue;
    const list = parseEntries(body[field], field, max);
    if ("error" in list) return list;
    out[field] = list.ok;
  }
  if (out.birthday && !validBirthday(out.birthday)) return { error: "birthday must be yyyy-MM-dd, or --MM-dd with no year" };
  const names = { firstName: null, lastName: null, organisation: null, ...current, ...out };
  if (!contactName(names)) return { error: "A contact needs a name or an organisation" };
  return { ok: out };
}

/** The lists are JSON text in the table. */
export function toRow({ phones, emails, ...fields }: Partial<CardContact>) {
  return { ...fields, ...(phones && { phones: JSON.stringify(phones) }), ...(emails && { emails: JSON.stringify(emails) }) };
}

const fromRow = (row: ContactRow): Contact => ({ ...row, phones: JSON.parse(row.phones) as ContactEntry[], emails: JSON.parse(row.emails) as ContactEntry[] });

export function listContacts(householdId: number): Contact[] {
  const rows = db.select().from(contacts).where(eq(contacts.householdId, householdId)).all().map(fromRow);
  return rows.sort((a, b) => contactName(a).localeCompare(contactName(b)));
}

export function getContact(householdId: number, id: number): Contact | null {
  const row = db.select().from(contacts).where(and(eq(contacts.id, id), eq(contacts.householdId, householdId))).get();
  return row ? fromRow(row) : null;
}
