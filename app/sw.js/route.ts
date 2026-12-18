// The service worker, served from the root so it controls every page.
// Built once per deploy: the version changes, so phones pick up the new app shell.
export const dynamic = "force-static";

const VERSION = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now());

const source = String.raw`
const VERSION = ${JSON.stringify(VERSION)};
const SHELL = "shell-" + VERSION;
const STATIC = "static-v1";   // hashed file names, safe to keep across versions
const PHOTOS = "photos-v1";
// Every screen is a static shell that draws itself from the phone's copy of the event.
const PAGES = ["/", "/log", "/logged", "/me", "/board", "/checkin"];
const NAV_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(precache().finally(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("shell-") && key !== SHELL) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function precache() {
  const shell = await caches.open(SHELL);
  const assets = new Set(["/manifest.webmanifest", "/icons/icon-192.png"]);
  await Promise.all(PAGES.map(async (path) => {
    try {
      const res = await fetch(path, { credentials: "include", cache: "no-store" });
      if (!res.ok || res.redirected) return;
      const html = await res.clone().text();
      await shell.put(path, res);
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
    } catch {}
  }));
  const stat = await caches.open(STATIC);
  await Promise.all([...assets].map(async (url) => {
    try {
      const cache = url.startsWith("/_next/static/") ? stat : shell;
      if (await cache.match(url)) return;
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    } catch {}
  }));
}

self.addEventListener("message", (event) => {
  // The app asks us to keep wall photos for offline use.
  if (event.data && event.data.type === "cache-photos") {
    event.waitUntil(cachePhotos(event.data.urls || []));
  }
});

async function cachePhotos(urls) {
  const cache = await caches.open(PHOTOS);
  await Promise.all(urls.map(async (url) => {
    try {
      if (await cache.match(url)) return;
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    } catch {}
  }));
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(STATIC, req));
    return;
  }
  if (url.pathname.startsWith("/walls/") || url.pathname.startsWith("/photos/")) {
    event.respondWith(staleWhileRevalidate(PHOTOS, req));
    return;
  }
  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(staleWhileRevalidate(SHELL, req));
    return;
  }
  // Server component requests from in-app navigation. With no signal, fail fast:
  // Next.js then does a full page load, which the shell cache answers.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (req.mode === "navigate") {
    event.respondWith(navigate(event, url));
  }
});

async function cacheFirst(name, req) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(name, req) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}

// Network first, so a signed-out phone still gets sent to sign in. With no signal
// (or a signal too weak to answer in 4 seconds), the cached shell for that screen.
async function navigate(event, url) {
  const key = PAGES.includes(url.pathname) ? url.pathname : null;
  const shell = await caches.open(SHELL);
  const net = fetch(event.request).then((res) => {
    if (key && res.ok && !res.redirected) shell.put(key, res.clone());
    return res;
  });
  try {
    return await (key ? withTimeout(net, NAV_TIMEOUT_MS) : net);
  } catch {
    const hit = key ? await shell.match(key) : await shell.match("/");
    if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }
}
`;

export function GET() {
  return new Response(source, {
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "no-cache, no-store, must-revalidate",
      "service-worker-allowed": "/",
    },
  });
}
