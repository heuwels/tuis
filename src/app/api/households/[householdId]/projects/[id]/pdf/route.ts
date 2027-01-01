import { NextResponse } from "@/lib/http";
import { requestScopes } from "@/lib/auth/validate";
import { cleanName, makeDataLink } from "@/lib/files";
import { projectPdf, type ProjectDetail, type SiteDrawing } from "@/lib/projectPdf";
import { projectDetail } from "@/lib/projects";
import { handle, ids } from "@/lib/site/route-helpers";
import { loadFeatures, render } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string }> };

/** The site plan with the changes of the project, in the words of the Site plan tab in the app. */
function siteDrawing(householdId: number, project: ProjectDetail): SiteDrawing | null {
  if (!project.site) return null;
  const { siteId, add, remove, appliedAt } = project.site;
  const drawing = render(householdId, siteId, { projectId: project.id, outline: false, zoom: 1 });
  // The household can delete a site that a plan names.
  if ("error" in drawing) return null;
  if (appliedAt) return { svg: drawing.ok.svg, note: "The changes are in the site plan.", changes: [] };
  const names = new Map(loadFeatures(siteId).map((f) => [f.key, f.name]));
  return {
    svg: drawing.ok.svg,
    note: "Green shows what the project adds or moves. Orange shows what it takes away or moves from.",
    changes: [
      ...add.filter((f) => !names.has(f.key)).map((f) => `New: ${f.name ?? f.key}`),
      ...add.filter((f) => names.has(f.key)).map((f) => `Moves or changes: ${f.name ?? names.get(f.key) ?? f.key}`),
      ...remove.map((key) => `Goes: ${names.get(key) ?? key}`),
    ],
  };
}

/**
 * Make the PDF of a project, and a link to it that works for a few minutes.
 * A token with no sites:read gets a PDF without the site plan.
 */
export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "make the PDF", async () => {
    const auth = await requestScopes(request);
    if ("error" in auth) return auth.error;
    const { householdId, id } = await ids(params);
    const project = projectDetail(householdId, parseInt(id));
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    const site = !auth.scopes || auth.scopes.includes("sites:read") ? siteDrawing(householdId, project) : null;
    const name = cleanName(`${project.title.replace(/[/\\]/g, " ").slice(0, 150)}.pdf`, ".pdf");
    // The browser shows the PDF, and the person prints it or saves it from there.
    const url = makeDataLink({ name, contentType: "application/pdf", data: await projectPdf(project, site), download: false });
    return NextResponse.json({ url, name }, { headers: { "Cache-Control": "no-store" } });
  });
}
