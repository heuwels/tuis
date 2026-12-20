import { NextResponse } from "@/lib/http";
import { handle, ids } from "@/lib/site/route-helpers";
import { svgToPng } from "@/lib/site/png";
import { render, renderQuery } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

/**
 * The drawing of the site. ?format=json (default) gives { svg, width, height }
 * for the app. ?format=svg and ?format=png give the image. Other options:
 * project=<id> (draw its changes), backdrop=1 (the photo), labels=0, sizes=0,
 * width=<px> (PNG only).
 */
export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "draw the site", async () => {
    const { householdId, siteId } = await ids(params);
    const url = new URL(request.url);
    const r = render(householdId, siteId, renderQuery(url));
    if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status ?? 400 });
    const format = url.searchParams.get("format") ?? "json";
    if (format === "svg") return new Response(r.ok.svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" } });
    if (format === "png") {
      const width = Number(url.searchParams.get("width") ?? 1200) || 1200;
      const png = await svgToPng(r.ok.svg, width);
      return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
    }
    return NextResponse.json(r.ok);
  });
}
