import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { shoppingItems, shoppingLists, itemHistory } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";

export async function POST(request: Request) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const body = await request.json();
    const { listId, name, quantity, addedBy } = body;

    if (!listId || !name) {
      return NextResponse.json(
        { error: "listId and name are required" },
        { status: 400 }
      );
    }

    // The app gives each item its own ID. It sends an item again when it got
    // no answer, so an item that is already here must not make a second row.
    const clientId = typeof body.clientId === "string" && body.clientId ? body.clientId.slice(0, 64) : null;
    if (clientId) {
      const [saved] = await db
        .select({ id: shoppingItems.id })
        .from(shoppingItems)
        .where(eq(shoppingItems.clientId, clientId));
      if (saved) return NextResponse.json({ success: true, id: saved.id });
    }

    const [list] = await db
      .select({ id: shoppingLists.id })
      .from(shoppingLists)
      .where(eq(shoppingLists.id, listId));
    if (!list) {
      return NextResponse.json({ error: "List not found" }, { status: 404 });
    }

    // Add item to list
    const result = await db.insert(shoppingItems).values({
      listId,
      name: name.trim(),
      quantity: quantity || null,
      addedBy: addedBy || null,
      clientId,
    });

    // Update item history for autocomplete
    const normalizedName = name.trim().toLowerCase();
    try {
      await db.insert(itemHistory).values({
        name: normalizedName,
        useCount: 1,
        lastUsed: new Date().toISOString(),
      });
    } catch {
      // Item already exists, update count
      await db
        .update(itemHistory)
        .set({
          useCount: sql`${itemHistory.useCount} + 1`,
          lastUsed: new Date().toISOString(),
        })
        .where(eq(itemHistory.name, normalizedName));
    }

    return NextResponse.json(
      { success: true, id: Number(result.lastInsertRowid) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating shopping item:", error);
    return NextResponse.json(
      { error: "Failed to create shopping item" },
      { status: 500 }
    );
  }
}
