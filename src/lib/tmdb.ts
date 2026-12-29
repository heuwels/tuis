import { imagePath, type Media, type MediaType } from "@/lib/media";

// The Movie Database (TMDB): the source that Jellyfin uses for films and shows.
// The household sets its own key in TMDB_API_KEY. Without a key, Tuis sends
// nothing to TMDB.

const API = "https://api.themoviedb.org/3";
const TIMEOUT_MS = 8_000;
const MAX_RESULTS = 8;

export interface TitleMatch {
  type: MediaType;
  id: number;
  title: string;
  year: number | null;
  overview: string | null;
  posterPath: string | null;
}

/** An error with a message that the app can show. It never holds the key. */
export class TmdbError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "TmdbError";
  }
}

const apiKey = () => process.env.TMDB_API_KEY?.trim() || null;

export const tmdbConfigured = () => apiKey() !== null;

async function call(path: string, params: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const key = apiKey();
  if (!key) throw new TmdbError("This server has no TMDB key.", 503);
  const url = new URL(`${API}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const headers: Record<string, string> = { Accept: "application/json" };
  // TMDB gives two credentials. The read access token has dots and goes in a
  // header. The short API key goes in the address.
  if (key.includes(".")) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  let res: Response;
  let body: unknown;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    body = res.ok ? await res.json() : null;
  } catch {
    // Do not pass the cause on: it can hold the address with the key.
    throw new TmdbError("Tuis can't reach TMDB. Try again.", 502);
  }
  if (res.status === 401) throw new TmdbError("TMDB didn't accept the key of this server. Check TMDB_API_KEY.", 502);
  if (res.status === 404) throw new TmdbError("TMDB doesn't have this title.", 404);
  if (res.status === 429) throw new TmdbError("TMDB is busy. Try again in a minute.", 502);
  if (!res.ok || !body || typeof body !== "object") throw new TmdbError("TMDB has a problem. Try again later.", 502);
  return body as Record<string, unknown>;
}

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const num = (value: unknown) => (typeof value === "number" && value > 0 ? value : null);
const yearOf = (value: unknown) => {
  const match = typeof value === "string" ? /^(\d{4})/.exec(value) : null;
  return match ? Number(match[1]) : null;
};

/** Find films and shows by name. TMDB puts the best match first. */
export async function searchTitles(query: string): Promise<TitleMatch[]> {
  const body = await call("/search/multi", { query, include_adult: "false" });
  const results = Array.isArray(body.results) ? (body.results as Record<string, unknown>[]) : [];
  return results
    .flatMap((r): TitleMatch[] => {
      const type = r.media_type;
      // The search also gives people.
      if (type !== "movie" && type !== "tv") return [];
      const title = str(type === "movie" ? r.title : r.name);
      if (!title || typeof r.id !== "number") return [];
      return [
        {
          type,
          id: r.id,
          title,
          year: yearOf(type === "movie" ? r.release_date : r.first_air_date),
          overview: str(r.overview),
          posterPath: imagePath(r.poster_path),
        },
      ];
    })
    .slice(0, MAX_RESULTS);
}

/** Get the facts of one film or show. */
export async function titleDetails(type: MediaType, id: number, now: Date = new Date()): Promise<Media> {
  const d = await call(`/${type}/${id}`);
  const title = str(type === "movie" ? d.title : d.name);
  if (!title) throw new TmdbError("TMDB has a problem. Try again later.", 502);
  const episodes = Array.isArray(d.episode_run_time) ? d.episode_run_time : [];
  const genres = Array.isArray(d.genres) ? (d.genres as { name?: unknown }[]) : [];
  const score = num(d.vote_average);
  return {
    source: "tmdb",
    type,
    id,
    title,
    year: yearOf(type === "movie" ? d.release_date : d.first_air_date),
    overview: str(d.overview),
    genres: genres.map((g) => str(g.name)).filter((g): g is string => g !== null),
    runtime: type === "movie" ? num(d.runtime) : num(episodes[0]),
    seasons: type === "tv" ? num(d.number_of_seasons) : null,
    score: score === null ? null : Math.round(score * 10) / 10,
    posterPath: imagePath(d.poster_path),
    backdropPath: imagePath(d.backdrop_path),
    fetchedAt: now.toISOString(),
  };
}
