import fs from "fs";
import path from "path";
import { dataDir } from "@/lib/data-dir";
import crypto from "crypto";

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

/** The extension that the server gives to a file of each type. */
export const EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
};

/** The size limit of a file. MAX_UPLOAD_SIZE_MB sets it. src/server/index.ts allows this and some room. */
export const maxUploadBytes = () => (parseInt(process.env.MAX_UPLOAD_SIZE_MB || "50") || 50) * 1024 * 1024;

/** A category is one folder name, so that a file cannot go outside the uploads folder. */
export const validCategory = (category: string) => /^[\w-]{1,50}$/.test(category);

const ALLOWED_EXTENSIONS = new Set(Object.keys(MIME_TYPES));

function getUploadRoot(): string {
  return path.join(dataDir(), "uploads");
}

function safePath(key: string): string | null {
  const root = getUploadRoot();
  const resolved = path.resolve(root, key);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) return null;
  return resolved;
}

export function put(category: string, filename: string, data: Buffer): string {
  if (!validCategory(category)) throw new Error("Invalid category");
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`Disallowed file extension: ${ext}`);
  }

  const root = getUploadRoot();
  const dir = path.join(root, category);
  fs.mkdirSync(dir, { recursive: true });

  const id = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const key = `${category}/${id}${ext}`;
  const fullPath = path.join(root, key);

  fs.writeFileSync(fullPath, data);
  return key;
}

export function get(key: string): { data: Buffer; contentType: string } | null {
  const fullPath = safePath(key);
  if (!fullPath || !fs.existsSync(fullPath)) return null;

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  return { data: fs.readFileSync(fullPath), contentType };
}

export function remove(key: string): void {
  const fullPath = safePath(key);
  if (fullPath && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}
