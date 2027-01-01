// Contact files (vCard 3.0) for the address books of iOS and Android.
//
// This file is the same in the server (src/lib) and in the app
// (apps/mobile/src/lib). The demo of the app uses the copy. A server test fails
// when the files differ.

export type PhoneBook = "ios" | "android";

export const CONTACT_LABELS = ["mobile", "home", "work", "other"] as const;
export type ContactLabel = (typeof CONTACT_LABELS)[number];

/** A phone number or an email address. */
export interface ContactEntry {
  label: ContactLabel;
  value: string;
}

export interface CardContact {
  firstName: string | null;
  lastName: string | null;
  organisation: string | null;
  group: string | null;
  phones: ContactEntry[];
  emails: ContactEntry[];
  street: string | null;
  suburb: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  /** yyyy-MM-dd, or --MM-dd when the year is not known. */
  birthday: string | null;
  notes: string | null;
}

/** The name to show: the person, or else the organisation. */
export function contactName(c: Pick<CardContact, "firstName" | "lastName" | "organisation">): string {
  return [c.firstName, c.lastName].filter(Boolean).join(" ") || c.organisation || "";
}

/** True for yyyy-MM-dd and --MM-dd, when the day exists. 29 February is correct without a year. */
export function validBirthday(value: string): boolean {
  const m = /^(?:(\d{4})|-)-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [m[1] ? Number(m[1]) : 2000, Number(m[2]), Number(m[3])];
  if (year < 1800 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");

const byteLength = (char: string) => {
  const code = char.codePointAt(0)!;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** A line has 75 bytes at most. A longer line continues on the next line, after a space. */
function fold(line: string): string {
  let out = "";
  let size = 0;
  for (const char of line) {
    const bytes = byteLength(char);
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

const types = (list: string[]) => list.map((t) => `;TYPE=${t}`).join("");

// iOS has the type OTHER. Android makes a custom label from it, and uses its
// own "Other" when there is no type that it knows.
function phoneTypes(label: ContactLabel, book: PhoneBook): string[] {
  if (label === "mobile") return ["CELL", "VOICE"];
  if (label === "other") return book === "ios" ? ["OTHER", "VOICE"] : ["VOICE"];
  return [label.toUpperCase(), "VOICE"];
}

function emailTypes(label: ContactLabel, book: PhoneBook): string[] {
  if (label === "home" || label === "work") return ["INTERNET", label.toUpperCase()];
  return book === "ios" ? ["INTERNET", "OTHER"] : ["INTERNET"];
}

function birthdayLine(birthday: string, book: PhoneBook): string {
  // iOS cannot read a date with no year. It uses the year 1604 and hides it.
  if (birthday.startsWith("--") && book === "ios") return `BDAY;VALUE=date;X-APPLE-OMIT-YEAR=1604:1604-${birthday.slice(2)}`;
  return `BDAY:${birthday}`;
}

export function toVcard(c: CardContact, book: PhoneBook): string {
  const text = (v: string | null) => escape(v ?? "");
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${text(c.lastName)};${text(c.firstName)};;;`, `FN:${escape(contactName(c))}`];
  if (c.organisation) lines.push(`ORG:${text(c.organisation)}`);
  if (book === "ios" && !c.firstName && !c.lastName) lines.push("X-ABShowAs:COMPANY");
  for (const p of c.phones) lines.push(`TEL${types(phoneTypes(p.label, book))}:${escape(p.value)}`);
  for (const e of c.emails) lines.push(`EMAIL${types(emailTypes(e.label, book))}:${escape(e.value)}`);
  const address = [c.street, c.suburb, c.state, c.postcode, c.country];
  if (address.some(Boolean)) lines.push(`ADR;TYPE=HOME:;;${address.map(text).join(";")}`);
  if (c.birthday) lines.push(birthdayLine(c.birthday, book));
  if (c.group) lines.push(`CATEGORIES:${text(c.group)}`);
  if (c.notes) lines.push(`NOTE:${text(c.notes)}`);
  lines.push("END:VCARD");
  return lines.map((line) => `${fold(line)}\r\n`).join("");
}

export const toVcards = (contacts: CardContact[], book: PhoneBook) => contacts.map((c) => toVcard(c, book)).join("");
