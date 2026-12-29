import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { appliances } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";
import { addFile, listFiles } from "@/lib/files";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ householdId: string; id: string }> };

/** The ID of the appliance, or null if this household does not have it. */
async function applianceId({ params }: Context): Promise<number | null> {
  const { householdId, id } = await params;
  const [row] = await db
    .select({ id: appliances.id })
    .from(appliances)
    .where(and(eq(appliances.id, parseInt(id)), eq(appliances.householdId, parseInt(householdId))));
  return row?.id ?? null;
}

const notFound = () => NextResponse.json({ error: "Appliance not found" }, { status: 404 });

export async function GET(request: Request, context: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const id = await applianceId(context);
    return id === null ? notFound() : NextResponse.json(await listFiles("appliance", id));
  } catch (error) {
    console.error("Error listing files:", error);
    return NextResponse.json({ error: "Failed to list files" }, { status: 500 });
  }
}

/** Add a file: multipart form data with "file" and "kind" (manual, warranty, receipt or other). */
export async function POST(request: Request, context: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const id = await applianceId(context);
    if (id === null) return notFound();

    let form: FormData;
    try {
      form = (await request.formData()) as FormData;
    } catch {
      return NextResponse.json({ error: "Send the file as multipart form data" }, { status: 400 });
    }
    const result = await addFile("appliance", id, form);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result.file, { status: 201 });
  } catch (error) {
    console.error("Error adding a file:", error);
    return NextResponse.json({ error: "Failed to add the file" }, { status: 500 });
  }
}
