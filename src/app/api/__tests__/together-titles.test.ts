import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "@/lib/db/schema";

let testDb: ReturnType<typeof drizzle>;
let sqlite: Database;

vi.mock("@/lib/db", () => ({
  get db() {
    return testDb;
  },
  schema,
}));

import * as list from "@/app/api/together/route";
import * as one from "@/app/api/together/[id]/route";
import * as exporter from "@/app/api/together/export/route";
import * as importer from "@/app/api/together/import/route";
import * as titles from "@/app/api/together/titles/route";
import * as title from "@/app/api/together/titles/[type]/[id]/route";
import { cleanMedia, parseMedia } from "@/lib/media";
import { refreshOldMedia } from "@/lib/media-refresh";

const fetchMock = vi.fn<(url: URL, init: RequestInit) => Promise<Response>>();

const MOVIE = {
  id: 5257,
  title: "The Dish",
  release_date: "2000-10-19",
  overview: "A telescope in Parkes.",
  genres: [{ id: 35, name: "Comedy" }],
  runtime: 101,
  vote_average: 6.843,
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
};
const SHOW = { id: 82728, name: "Bluey", first_air_date: "2018-10-01", overview: "", genres: [], episode_run_time: [], number_of_seasons: 3, vote_average: 0, poster_path: null, backdrop_path: null };

const url = "http://localhost/api/together";
const request = (method: string, body?: unknown, path = "") => new Request(`${url}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
const params = <T,>(value: T) => ({ params: Promise.resolve(value) });
const search = (q: string) => titles.GET(request("GET", undefined, `/titles?q=${encodeURIComponent(q)}`));
const details = (type: string, id: string) => title.GET(request("GET"), params({ type, id }));
const read = async (id: number) => (await one.GET(request("GET"), params({ id: String(id) }))).json();

const media = (more = {}) => ({ source: "tmdb", type: "movie", id: 5257, title: "The Dish", year: 2000, overview: "Old text", genres: ["Comedy"], runtime: 101, seasons: null, score: 6.8, posterPath: "/poster.jpg", backdropPath: null, fetchedAt: new Date().toISOString(), ...more });

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(`CREATE TABLE activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, category TEXT NOT NULL, image_url TEXT, notes TEXT,
    status TEXT NOT NULL DEFAULT 'wishlist', completed_date TEXT, rating INTEGER, url TEXT, location TEXT,
    estimated_cost TEXT, duration TEXT, season TEXT, priority TEXT DEFAULT 'medium', tags TEXT, review TEXT, media TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  testDb = drizzle(sqlite, { schema });
  vi.stubEnv("TMDB_API_KEY", "shortkey");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sqlite.close();
});

describe("GET /api/together/titles", () => {
  it("sends nothing to TMDB with no key", async () => {
    vi.stubEnv("TMDB_API_KEY", "");
    expect(await (await search("dish")).json()).toEqual({ configured: false, results: [] });
    expect((await details("movie", "5257")).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives films and shows, and leaves out people", async () => {
    fetchMock.mockResolvedValue(Response.json({ results: [{ ...MOVIE, media_type: "movie" }, { id: 1, name: "Sam Neill", media_type: "person" }, { ...SHOW, media_type: "tv" }] }));
    const body = await (await search("the dish & co")).json();
    expect(body.results).toEqual([
      { type: "movie", id: 5257, title: "The Dish", year: 2000, overview: "A telescope in Parkes.", posterPath: "/poster.jpg" },
      { type: "tv", id: 82728, title: "Bluey", year: 2018, overview: null, posterPath: null },
    ]);
    const sent = fetchMock.mock.calls[0][0];
    expect(sent.origin + sent.pathname).toBe("https://api.themoviedb.org/3/search/multi");
    expect(sent.searchParams.get("query")).toBe("the dish & co");
    expect(sent.searchParams.get("api_key")).toBe("shortkey");
  });

  it("sends a read access token in the header and not in the address", async () => {
    vi.stubEnv("TMDB_API_KEY", "aa.bb.cc");
    fetchMock.mockResolvedValue(Response.json({ results: [] }));
    await search("dish");
    const [sent, init] = fetchMock.mock.calls[0];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer aa.bb.cc");
    expect(sent.href).not.toContain("aa.bb.cc");
  });

  it("does not ask TMDB for an empty search", async () => {
    expect(await (await search("  ")).json()).toEqual({ configured: true, results: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains each problem and never shows the key", async () => {
    fetchMock.mockRejectedValueOnce(new Error("failed: https://api.themoviedb.org/3?api_key=shortkey"));
    const down = await search("dish");
    expect(down.status).toBe(502);
    expect(await down.text()).not.toContain("shortkey");
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    // Not 401: the app reads 401 as "pair this device again".
    const refused = await search("dish");
    expect(refused.status).toBe(502);
    expect((await refused.json()).error).toContain("TMDB_API_KEY");
  });
});

describe("GET /api/together/titles/:type/:id", () => {
  it("gives the facts of a film and of a show", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(MOVIE));
    expect(await (await details("movie", "5257")).json()).toMatchObject({ source: "tmdb", type: "movie", year: 2000, genres: ["Comedy"], runtime: 101, seasons: null, score: 6.8, posterPath: "/poster.jpg", backdropPath: "/backdrop.jpg" });
    fetchMock.mockResolvedValueOnce(Response.json(SHOW));
    expect(await (await details("tv", "82728")).json()).toMatchObject({ type: "tv", title: "Bluey", overview: null, runtime: null, seasons: 3, score: null });
  });

  it("refuses an unknown type or ID, and passes on a 404", async () => {
    expect((await details("person", "1")).status).toBe(400);
    expect((await details("movie", "1/../2")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect((await details("movie", "9")).status).toBe(404);
  });
});

describe("the media of an activity", () => {
  const create = async (body: object) => (await (await list.POST(request("POST", { title: "The Dish", category: "film", ...body }))).json()).id as number;
  const put = (id: number, body: object) => one.PUT(request("PUT", { title: "The Dish", category: "film", ...body }), params({ id: String(id) }));

  it("stays when an older client saves without it, and goes with null", async () => {
    const id = await create({ media: media() });
    expect(parseMedia((await read(id)).media)).toMatchObject({ id: 5257, runtime: 101 });
    expect((await put(id, { status: "planned" })).status).toBe(200);
    expect(await read(id)).toMatchObject({ status: "planned", media: expect.stringContaining("5257") });
    await put(id, { media: null });
    expect((await read(id)).media).toBeNull();
  });

  it("refuses media with a bad shape and drops a bad image path", async () => {
    expect((await list.POST(request("POST", { title: "x", category: "film", media: { id: 1 } }))).status).toBe(400);
    const id = await create({});
    expect((await put(id, { media: "text" })).status).toBe(400);
    expect(cleanMedia(media({ posterPath: "//evil.example/a.jpg", backdropPath: "/../a.jpg" }))).toMatchObject({ posterPath: null, backdropPath: null });
  });

  it("goes through an export and an import", async () => {
    await create({ media: media() });
    const data = await (await exporter.GET(new Request(`${url}/export?format=json`))).json();
    expect(data.activities[0].media).toMatchObject({ title: "The Dish" });
    expect((await importer.POST(request("POST", data))).status).toBe(201);
    const rows = await (await list.GET(request("GET"))).json();
    expect(rows).toHaveLength(2);
    expect(rows[0].media).toBe(rows[1].media);
    expect((await importer.POST(request("POST", [{ title: "x", category: "film", media: { id: 1 } }]))).status).toBe(400);
  });
});

describe("refreshOldMedia", () => {
  const add = (id: number, fetchedAt: string) => {
    sqlite.query("INSERT INTO activities (id, title, category, media, updated_at) VALUES (?, 'The Dish', 'film', ?, '2026-01-01')").run(id, JSON.stringify(media({ fetchedAt })));
    return sqlite.query("SELECT id, media FROM activities WHERE id = ?").get(id) as { id: number; media: string };
  };
  const row = (id: number) => sqlite.query("SELECT media, updated_at FROM activities WHERE id = ?").get(id) as { media: string; updated_at: string };
  const now = new Date("2026-12-29T00:00:00Z");

  it("gets a new copy after 30 days and does not change updatedAt", async () => {
    fetchMock.mockImplementation(async () => Response.json(MOVIE));
    await refreshOldMedia([add(101, "2026-11-01T00:00:00Z"), add(102, "2026-12-20T00:00:00Z")], now);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(parseMedia(row(101).media)).toMatchObject({ overview: "A telescope in Parkes.", fetchedAt: now.toISOString() });
    expect(row(101).updated_at).toBe("2026-01-01");
    expect(parseMedia(row(102).media)?.overview).toBe("Old text");
  });

  it("keeps the old copy when TMDB fails, and waits a day", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockRejectedValue(new Error("offline"));
    const old = add(103, "2026-11-01T00:00:00Z");
    await refreshOldMedia([old], now);
    await refreshOldMedia([old], now);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(row(103).media).toBe(old.media);
    warn.mockRestore();
  });

  it("does not write over a change that the household made at the same time", async () => {
    const old = add(104, "2026-11-01T00:00:00Z");
    fetchMock.mockImplementation(async () => {
      sqlite.exec("UPDATE activities SET media = NULL WHERE id = 104");
      return Response.json(MOVIE);
    });
    await refreshOldMedia([old], now);
    expect(row(104).media).toBeNull();
  });
});
