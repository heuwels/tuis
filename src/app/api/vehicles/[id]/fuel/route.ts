import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { fuelLogs, vehicles } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";

export const dynamic = "force-dynamic";

const MAX_PHOTOS = 4;
const UPLOAD_KEY = /^[\w-]+\/[\w-]+\.\w+$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { id } = await params;
    const vehicleId = parseInt(id);

    const logs = await db
      .select()
      .from(fuelLogs)
      .where(eq(fuelLogs.vehicleId, vehicleId))
      .orderBy(desc(fuelLogs.date));

    return NextResponse.json(logs);
  } catch (error) {
    console.error("Error fetching fuel logs:", error);
    return NextResponse.json(
      { error: "Failed to fetch fuel logs" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { id } = await params;
    const vehicleId = parseInt(id);
    const body = await request.json();

    if (!body.date || !body.odometer || !body.litres || body.costTotal == null || body.costTotal === "") {
      return NextResponse.json(
        { error: "Date, odometer, litres and total cost are required" },
        { status: 400 }
      );
    }

    // Zero is a valid cost, for example for fuel from a jerry can that an
    // earlier fill paid for.
    if (!Number.isFinite(Number(body.costTotal)) || Number(body.costTotal) < 0) {
      return NextResponse.json(
        { error: "The total cost must be zero or more" },
        { status: 400 }
      );
    }

    const photos: unknown = body.photos ?? [];
    if (
      !Array.isArray(photos) ||
      photos.length > MAX_PHOTOS ||
      !photos.every((key) => typeof key === "string" && UPLOAD_KEY.test(key))
    ) {
      return NextResponse.json({ error: "The photos are not valid" }, { status: 400 });
    }

    // The app gives each fill its own ID. It sends a fill again when it got no
    // answer, so a fill that is already here must not make a second row.
    const clientId = typeof body.clientId === "string" && body.clientId ? body.clientId.slice(0, 64) : null;
    if (clientId) {
      const [saved] = await db
        .select({ id: fuelLogs.id })
        .from(fuelLogs)
        .where(eq(fuelLogs.clientId, clientId));
      if (saved) return NextResponse.json({ success: true, id: saved.id });
    }

    const costPerLitre = body.costPerLitre || (body.costTotal / body.litres);

    const result = await db.insert(fuelLogs).values({
      vehicleId,
      date: body.date,
      odometer: body.odometer,
      litres: body.litres,
      costTotal: body.costTotal,
      costPerLitre,
      station: body.station || null,
      isFullTank: body.isFullTank !== undefined ? (body.isFullTank ? 1 : 0) : 1,
      notes: body.notes || null,
      photos: photos.length > 0 ? (photos as string[]) : null,
      clientId,
      createdAt: null,
    });

    // Update vehicle odometer if fuel log odometer is higher
    const [vehicle] = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId));

    if (vehicle && (!vehicle.currentOdometer || body.odometer > vehicle.currentOdometer)) {
      await db
        .update(vehicles)
        .set({
          currentOdometer: body.odometer,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(vehicles.id, vehicleId));
    }

    return NextResponse.json(
      { success: true, id: Number(result.lastInsertRowid) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating fuel log:", error);
    return NextResponse.json(
      { error: "Failed to create fuel log" },
      { status: 500 }
    );
  }
}
