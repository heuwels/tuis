import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";
import { parseMedia } from "@/lib/media";
import { titleDetails, tmdbConfigured } from "@/lib/tmdb";

// TMDB does not allow a copy of its data that is older than 6 months. Tuis
// gets a new copy after 30 days, so a show also gets its new seasons.

const DAY = 86_400_000;
const REFRESH_AFTER = 30 * DAY;
/** The most titles to refresh for one request. */
const BATCH = 5;

// The last try for each activity, so a title that fails waits a day.
const lastTry = new Map<number, number>();

/**
 * Get new copies of the old facts in these activities. It runs after the
 * answer, and it never throws. It does not change `updatedAt`, because the
 * household did not change the activity.
 */
export async function refreshOldMedia(rows: { id: number; media: string | null }[], now: Date = new Date()): Promise<void> {
  if (!tmdbConfigured()) return;
  const old = rows
    .flatMap((row) => {
      const media = parseMedia(row.media);
      return media && now.getTime() - new Date(media.fetchedAt).getTime() > REFRESH_AFTER ? [{ ...row, media: row.media!, title: media }] : [];
    })
    .filter((row) => now.getTime() - (lastTry.get(row.id) ?? 0) > DAY)
    .slice(0, BATCH);
  for (const row of old) lastTry.set(row.id, now.getTime());
  for (const row of old) {
    try {
      const media = await titleDetails(row.title.type, row.title.id, now);
      // Write only if the row did not change while TMDB answered.
      await db
        .update(activities)
        .set({ media: JSON.stringify(media) })
        .where(and(eq(activities.id, row.id), eq(activities.media, row.media)));
    } catch (error) {
      console.warn(`Tuis did not refresh the film data of activity ${row.id}:`, error instanceof Error ? error.message : "unknown error");
    }
  }
}
