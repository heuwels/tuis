import { NextResponse } from "@/lib/http";
import { handle, ids } from "@/lib/site/route-helpers";
import { listContacts } from "@/lib/contacts";
import { cleanName, makeDataLink } from "@/lib/files";
import { contactName, toVcards } from "@/lib/vcard";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

/**
 * Make a link to a contact file that works for a few minutes.
 * ?for=ios|android, and ?id= for one contact or ?group= for one group.
 */
export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "export the contacts", async () => {
    const { householdId } = await ids(params);
    const query = new URL(request.url).searchParams;
    const book = query.get("for");
    if (book !== "ios" && book !== "android") return NextResponse.json({ error: "for must be ios or android" }, { status: 400 });
    const [id, group] = [query.get("id"), query.get("group")];
    const list = listContacts(householdId).filter((c) => (id === null || c.id === Number(id)) && (group === null || c.group === group));
    if (list.length === 0) return NextResponse.json({ error: "There are no contacts to export" }, { status: 404 });
    const name = cleanName(`${id !== null ? contactName(list[0]).replace(/[/\\]/g, " ") : (group ?? "Tuis contacts").replace(/[/\\]/g, " ")}.vcf`, ".vcf");
    // Safari shows the contacts of a file that opens in the page. Android opens a downloaded file with its contacts app.
    const url = makeDataLink({ name, contentType: "text/vcard; charset=utf-8", data: Buffer.from(toVcards(list, book)), download: book === "android" });
    return NextResponse.json({ url, name, count: list.length }, { headers: { "Cache-Control": "no-store" } });
  });
}
