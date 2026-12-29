import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { appliances } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";
import { deleteFile } from "@/lib/files";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request, { params }: { params: Promise<{ householdId: string; id: string; fileId: string }> }) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { householdId, id, fileId } = await params;
    const [appliance] = await db
      .select({ id: appliances.id })
      .from(appliances)
      .where(and(eq(appliances.id, parseInt(id)), eq(appliances.householdId, parseInt(householdId))));
    if (!appliance || !(await deleteFile("appliance", appliance.id, parseInt(fileId)))) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting a file:", error);
    return NextResponse.json({ error: "Failed to delete the file" }, { status: 500 });
  }
}
