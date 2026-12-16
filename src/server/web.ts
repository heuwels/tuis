import fs from "fs";
import path from "path";

// Serves the Expo web app (the export of apps/mobile). Each path that is not
// a file gets index.html, because the app does its own routing.

/** The pages of the old Next.js UI that have a new address in the app. */
const MOVED: Record<string, string> = {
  "/tasks": "/chores",
  "/login": "/",
  "/setup": "/",
};

/**
 * The old UI registered a service worker that cached its pages. This one
 * replaces it: it deletes the caches, removes itself and reloads the open
 * pages, so that they load the new app.
 */
const RETIRE_SERVICE_WORKER = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) await caches.delete(name);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
`;

const HASHED = /^\/(_expo\/static|assets)\//;

export function webDir(root: string): string {
  return process.env.TUIS_WEB_DIR ? path.resolve(process.env.TUIS_WEB_DIR) : path.join(root, "web");
}

let indexCache: { mtimeMs: number; html: string } | null = null;

function indexHtml(dir: string): string | null {
  const file = path.join(dir, "index.html");
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    return null;
  }
  if (indexCache?.mtimeMs === stat.mtimeMs) return indexCache.html;
  let html = fs.readFileSync(file, "utf8");
  if (fs.existsSync(path.join(dir, "manifest.json")) && !html.includes('rel="manifest"')) {
    html = html.replace(
      "</head>",
      '<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"></head>'
    );
  }
  indexCache = { mtimeMs: stat.mtimeMs, html };
  return html;
}

export async function serveWeb(request: Request, dir: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  if (pathname === "/sw.js") {
    return new Response(RETIRE_SERVICE_WORKER, {
      headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" },
    });
  }
  const moved = MOVED[pathname.replace(/\/+$/, "") || "/"];
  if (moved) return Response.redirect(new URL(moved + url.search, url).toString(), 308);

  const file = path.join(dir, path.normalize(pathname));
  if (file.startsWith(dir + path.sep) && pathname !== "/" && pathname !== "/index.html") {
    const blob = Bun.file(file);
    if (await blob.exists()) {
      const stat = fs.statSync(file);
      if (stat.isFile()) {
        return new Response(request.method === "HEAD" ? null : blob, {
          headers: {
            "content-type": blob.type,
            "content-length": String(stat.size),
            "cache-control": HASHED.test(pathname) ? "public, max-age=31536000, immutable" : "no-cache",
          },
        });
      }
    }
  }

  // A missing file (a path with an extension) is a 404, not the app.
  if (/\.[a-z0-9]+$/i.test(pathname) && pathname !== "/index.html") {
    return new Response("Not found", { status: 404 });
  }

  const html = indexHtml(dir);
  if (html === null) {
    return new Response("The web app is not built. Run: bun run build:web", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return new Response(request.method === "HEAD" ? null : html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
  });
}
