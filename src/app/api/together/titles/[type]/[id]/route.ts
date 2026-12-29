import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { titleDetails, TmdbError } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

/** The facts of one film or show from TMDB, ready for the `media` field of an activity. */
export async function GET(request: Request, { params }: { params: Promise<{ type: string; id: string }> }) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { type, id } = await params;
    if ((type !== "movie" && type !== "tv") || !/^[1-9]\d{0,9}$/.test(id)) {
      return NextResponse.json({ error: "Unknown title" }, { status: 400 });
    }
    return NextResponse.json(await titleDetails(type, Number(id)));
  } catch (error) {
    if (error instanceof TmdbError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error reading a title:", error);
    return NextResponse.json({ error: "Failed to read the title" }, { status: 500 });
  }
}
