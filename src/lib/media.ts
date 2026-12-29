// The facts about a film or a show that Tuis keeps with an activity. They come
// from TMDB (src/lib/tmdb.ts). The `media` column holds them as JSON text.

export type MediaType = "movie" | "tv";

export interface Media {
  source: "tmdb";
  type: MediaType;
  /** The ID in TMDB. */
  id: number;
  title: string;
  year: number | null;
  overview: string | null;
  genres: string[];
  /** Minutes: the film, or one episode. */
  runtime: number | null;
  /** The number of seasons of a show. */
  seasons: number | null;
  /** The score of the TMDB users, from 0 to 10. */
  score: number | null;
  /** Image paths on the TMDB image server, for example "/abc.jpg". */
  posterPath: string | null;
  backdropPath: string | null;
  /** The time of the copy. TMDB does not allow a copy older than 6 months. */
  fetchedAt: string;
}

const MAX_TEXT = 5000;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, MAX_TEXT) : null);

const positive = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

/** Only a plain file name, so that a client cannot store a different address. */
export const imagePath = (value: unknown): string | null => (typeof value === "string" && /^\/[\w-]+\.\w+$/.test(value) ? value : null);

/** Check the media that a client sends. Null when it is not usable. */
export function cleanMedia(value: unknown): Media | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const title = text(v.title);
  if (v.source !== "tmdb" || (v.type !== "movie" && v.type !== "tv") || !Number.isSafeInteger(v.id) || (v.id as number) < 1 || !title) return null;
  const fetched = typeof v.fetchedAt === "string" ? new Date(v.fetchedAt) : null;
  return {
    source: "tmdb",
    type: v.type,
    id: v.id as number,
    title,
    year: positive(v.year),
    overview: text(v.overview),
    genres: Array.isArray(v.genres) ? v.genres.map(text).filter((g): g is string => g !== null).slice(0, 20) : [],
    runtime: positive(v.runtime),
    seasons: positive(v.seasons),
    score: positive(v.score),
    posterPath: imagePath(v.posterPath),
    backdropPath: imagePath(v.backdropPath),
    // With no valid time, the copy counts as old and the server gets a new one.
    fetchedAt: (fetched && !Number.isNaN(fetched.getTime()) ? fetched : new Date(0)).toISOString(),
  };
}

/** Read the `media` column. */
export function parseMedia(json: string | null | undefined): Media | null {
  if (!json) return null;
  try {
    return cleanMedia(JSON.parse(json));
  } catch {
    return null;
  }
}

/**
 * The column value for the `media` field of a request body.
 * undefined: the body has no such field (an older client), so keep the value.
 */
export function mediaColumn(value: unknown): { ok: true; value: string | null | undefined } | { ok: false } {
  if (value === undefined) return { ok: true, value: undefined };
  if (value === null) return { ok: true, value: null };
  const media = cleanMedia(value);
  return media ? { ok: true, value: JSON.stringify(media) } : { ok: false };
}
