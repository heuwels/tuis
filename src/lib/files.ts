import { randomBytes } from "crypto";
import path from "path";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { files, type StoredFile } from "@/lib/db/schema";
import { EXTENSIONS, maxUploadBytes, put, remove } from "@/lib/storage";

// Files that belong to a record, for example the manual of an appliance. The
// `files` table has the facts, and the uploads folder has the data. To add
// files to one more area, add its name to FileOwner and add its routes.

export type FileOwner = "appliance";

export const FILE_KINDS = ["manual", "warranty", "receipt", "other"] as const;

/** A file as the API gives it. The storage key stays on the server. */
export interface FileInfo {
  id: number;
  kind: string;
  name: string;
  contentType: string;
  size: number;
  createdAt: string | null;
}

const info = ({ id, kind, name, contentType, size, createdAt }: StoredFile): FileInfo => ({ id, kind, name, contentType, size, createdAt });

const owned = (owner: FileOwner, ownerId: number) => and(eq(files.ownerType, owner), eq(files.ownerId, ownerId));

export async function listFiles(owner: FileOwner, ownerId: number): Promise<FileInfo[]> {
  const rows = await db.select().from(files).where(owned(owner, ownerId)).orderBy(asc(files.id));
  return rows.map(info);
}

export async function findFile(owner: FileOwner, ownerId: number, id: number): Promise<StoredFile | null> {
  const [row] = await db
    .select()
    .from(files)
    .where(and(owned(owner, ownerId), eq(files.id, id)));
  return row ?? null;
}

/** The name to show: no folders, no control characters, and an extension that agrees with the type. */
export function cleanName(name: string, ext: string): string {
  const base = path.basename(name.replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  if (!base || base === "." || base === "..") return `file${ext}`;
  return /\.[a-z0-9]{1,5}$/i.test(base) ? base : `${base}${ext}`;
}

/** Save an uploaded file for a record. Returns the file, or the problem to show. */
export async function addFile(owner: FileOwner, ownerId: number, form: FormData): Promise<{ file: FileInfo } | { error: string; status: number }> {
  const upload = form.get("file");
  const kind = form.get("kind") ?? "other";
  if (!upload || typeof upload === "string") return { error: "No file provided", status: 400 };
  if (typeof kind !== "string" || !(FILE_KINDS as readonly string[]).includes(kind)) {
    return { error: `kind must be one of: ${FILE_KINDS.join(", ")}`, status: 400 };
  }
  const contentType = upload.type.split(";")[0].trim().toLowerCase();
  const ext = EXTENSIONS[contentType];
  if (!ext) return { error: "Choose a PDF, or a JPEG, PNG, WebP or GIF image.", status: 400 };
  const max = maxUploadBytes();
  if (upload.size > max) return { error: `The file is too large. The limit is ${Math.floor(max / 1024 / 1024)} MB.`, status: 413 };
  if (upload.size === 0) return { error: "The file is empty.", status: 400 };

  // The extension comes from the type, not from the name that the client sent.
  const key = put(`${owner}s`, `file${ext}`, Buffer.from(await upload.arrayBuffer()));
  try {
    const [row] = await db
      .insert(files)
      .values({ ownerType: owner, ownerId, kind, name: cleanName(upload.name ?? "", ext), key, contentType, size: upload.size, createdAt: new Date().toISOString() })
      .returning();
    return { file: info(row) };
  } catch (error) {
    // No row knows this file, so do not leave it in the folder.
    remove(key);
    throw error;
  }
}

function removeData(row: StoredFile) {
  try {
    remove(row.key);
  } catch (error) {
    // The row is gone. A file that stays in the folder does no harm.
    console.warn(`Tuis did not delete the file ${row.key}:`, error);
  }
}

export async function deleteFile(owner: FileOwner, ownerId: number, id: number): Promise<boolean> {
  const row = await findFile(owner, ownerId, id);
  if (!row) return false;
  await db.delete(files).where(eq(files.id, row.id));
  removeData(row);
  return true;
}

/** Delete all the files of a record that the household deleted. */
export async function deleteFilesOf(owner: FileOwner, ownerId: number): Promise<void> {
  const rows = await db.select().from(files).where(owned(owner, ownerId));
  if (rows.length === 0) return;
  await db.delete(files).where(owned(owner, ownerId));
  rows.forEach(removeData);
}

// ─── Links ───────────────────────────────────────────────────────────────────
//
// A browser that opens a file cannot send the token of the app. So the app
// asks for a link that works for a few minutes and only for one file. The
// links are in memory: after a restart, the app asks for a new one.

export const LINK_MS = 5 * 60_000;
/** A file that is only in memory, for example the contacts for a phone. */
export interface DataFile {
  name: string;
  contentType: string;
  data: Uint8Array;
  /** The browser saves the file and does not show it. */
  download: boolean;
}

const links = new Map<string, { file: StoredFile | DataFile; expires: number }>();

export const makeLink = (file: StoredFile, now?: number) => addLink(file, now);
export const makeDataLink = (file: DataFile, now?: number) => addLink(file, now);

function addLink(file: StoredFile | DataFile, now = Date.now()): string {
  for (const [code, link] of links) if (link.expires <= now) links.delete(code);
  const code = randomBytes(24).toString("base64url");
  links.set(code, { file, expires: now + LINK_MS });
  return `/api/files/${code}`;
}

export function readLink(code: string, now = Date.now()): StoredFile | DataFile | null {
  const link = links.get(code);
  return link && link.expires > now ? link.file : null;
}
