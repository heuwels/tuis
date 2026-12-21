import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { vehicles, vehicleServices, fuelLogs } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";
import { tankSpans } from "@/lib/fuel";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { id } = await params;
    const vehicleId = parseInt(id);

    const [vehicle] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId));

    if (!vehicle) {
      return NextResponse.json(
        { error: "Vehicle not found" },
        { status: 404 }
      );
    }

    // Total fuel cost and litres
    const [fuelSummary] = await db
      .select({
        totalCost: sql<number>`COALESCE(SUM(${fuelLogs.costTotal}), 0)`,
        totalLitres: sql<number>`COALESCE(SUM(${fuelLogs.litres}), 0)`,
        minOdometer: sql<number>`MIN(${fuelLogs.odometer})`,
        maxOdometer: sql<number>`MAX(${fuelLogs.odometer})`,
      })
      .from(fuelLogs)
      .where(eq(fuelLogs.vehicleId, vehicleId));

    // Total service cost
    const [serviceSummary] = await db
      .select({
        totalCost: sql<number>`COALESCE(SUM(${vehicleServices.cost}), 0)`,
      })
      .from(vehicleServices)
      .where(eq(vehicleServices.vehicleId, vehicleId));

    // The fuel economy between full tanks
    const allFuelLogs = await db
      .select({
        id: fuelLogs.id,
        date: fuelLogs.date,
        odometer: fuelLogs.odometer,
        litres: fuelLogs.litres,
        isFullTank: fuelLogs.isFullTank,
      })
      .from(fuelLogs)
      .where(eq(fuelLogs.vehicleId, vehicleId));

    const spans = tankSpans(allFuelLogs);
    const totalEconomyLitres = spans.reduce((sum, s) => sum + s.litres, 0);
    const totalEconomyKm = spans.reduce((sum, s) => sum + s.distance, 0);

    const totalFuelCost = fuelSummary?.totalCost ?? 0;
    const totalServiceCost = serviceSummary?.totalCost ?? 0;
    const totalFuelLitres = fuelSummary?.totalLitres ?? 0;
    const minOdo = fuelSummary?.minOdometer;
    const maxOdo = fuelSummary?.maxOdometer;
    const totalKmTracked = minOdo && maxOdo ? maxOdo - minOdo : 0;

    const totalCost = totalFuelCost + totalServiceCost;
    const costPerKm = totalKmTracked > 0 ? totalCost / totalKmTracked : null;
    const avgFuelConsumption = totalEconomyKm > 0
      ? (totalEconomyLitres / totalEconomyKm) * 100
      : null;

    return NextResponse.json({
      totalFuelCost,
      totalServiceCost,
      totalCost,
      totalFuelLitres,
      totalKmTracked,
      costPerKm,
      avgFuelConsumption,
    });
  } catch (error) {
    console.error("Error fetching vehicle costs:", error);
    return NextResponse.json(
      { error: "Failed to fetch vehicle costs" },
      { status: 500 }
    );
  }
}
