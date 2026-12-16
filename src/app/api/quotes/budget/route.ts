import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";

export const dynamic = "force-dynamic";

const ACTUAL_API_URL = process.env.ACTUAL_API_URL;

// Keep the budget summary for 5 minutes, as the Next.js fetch cache did.
const CACHE_MS = 5 * 60 * 1000;
let cached: { at: number; data: { categories?: { name: string; budgeted: number; spent: number; balance: number }[] } } | null = null;

export async function GET(request: Request) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    if (!ACTUAL_API_URL) {
      return NextResponse.json({
        found: false,
        budgeted: 0,
        spent: 0,
        remaining: 0,
        categoryName: null,
      });
    }

    if (!cached || Date.now() - cached.at > CACHE_MS) {
      const response = await fetch(`${ACTUAL_API_URL}/api/budget/summary`, {
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        return NextResponse.json(
          { error: "Failed to fetch budget" },
          { status: 502 }
        );
      }
      cached = { at: Date.now(), data: await response.json() };
    }
    const data = cached.data;

    // Find the "Home Maintenance" category (exact match first)
    const category = data.categories?.find(
      (c: { name: string }) => c.name === "Home Maintenance"
    );

    if (!category) {
      return NextResponse.json({
        found: false,
        budgeted: 0,
        spent: 0,
        remaining: 0,
        categoryName: null,
      });
    }

    return NextResponse.json({
      found: true,
      budgeted: category.budgeted,
      spent: category.spent,
      remaining: category.balance,
      categoryName: category.name,
    });
  } catch (error) {
    console.error("Error fetching budget from Actual:", error);
    return NextResponse.json(
      { error: "Failed to connect to Actual Budget" },
      { status: 502 }
    );
  }
}
