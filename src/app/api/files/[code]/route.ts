import { NextResponse } from "@/lib/http";
import { readLink } from "@/lib/files";
import { get } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Public. The code in the address is the permission: it is random, it is for
 * one file, and it works for a few minutes. See makeLink in src/lib/files.ts.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const file = readLink((await params).code);
  const data = file && ("data" in file ? file.data : get(file.key)?.data);
  if (!file || !data) {
    return new NextResponse("This link is too old. Open the file again in Tuis.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const ascii = file.name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `${"download" in file && file.download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
