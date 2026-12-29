import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { searchTitles, tmdbConfigured, TmdbError } from "@/lib/tmdb";

export const dynamic = "force-dynamic";

/**
 * Find films and shows in TMDB: GET /api/together/titles?q=<name>.
 * `configured` is false when the server has no TMDB key.
 */
export async function GET(request: Request) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    if (!tmdbConfigured()) return NextResponse.json({ configured: false, results: [] });
    const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 200);
    return NextResponse.json({ configured: true, results: q ? await searchTitles(q) : [] });
  } catch (error) {
    if (error instanceof TmdbError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Error searching titles:", error);
    return NextResponse.json({ error: "Failed to search titles" }, { status: 500 });
  }
}
