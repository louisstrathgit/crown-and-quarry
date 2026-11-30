const CACHE_VERSION = "1";
const SCOPE_URL = new URL(self.registration.scope);
const CACHE_PREFIX = "crown-quarry:" + SCOPE_URL.pathname + ":";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

const APP_SHELL = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];
const APP_SHELL_PATHS = new Set(APP_SHELL.map((path) => new URL(path, SCOPE_URL).pathname));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(APP_SHELL);
      await self.skipWaiting();
    } catch (error) {
      try { await caches.delete(CACHE_NAME); }
      catch (cleanupError) { console.error("Could not remove the incomplete Crown & Quarry cache.", cleanupError); }
      console.error("Crown & Quarry service worker installation failed.", error);
      throw error;
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function networkFirst(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok && !url.search) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(new Request(url.origin + url.pathname), response.clone());
      } catch (error) {
        console.warn("Could not update the Crown & Quarry app-shell cache.", error);
      }
    }
    return response;
  } catch (networkError) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const fallback = await cache.match(new Request(url.origin + url.pathname));
      if (fallback) return fallback;
    } catch (cacheError) {
      console.warn("Could not read the Crown & Quarry app-shell cache.", cacheError);
    }
    return new Response("Crown & Quarry is unavailable offline.", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
}

function isAllowedStaticLibrary(url) {
  if (url.hostname === "cdn.jsdelivr.net")
    return url.pathname.startsWith("/npm/sql.js@1.10.3/dist/");
  if (url.hostname === "fonts.googleapis.com")
    return url.pathname === "/css2";
  if (url.hostname === "fonts.gstatic.com")
    return url.pathname.startsWith("/s/");
  return false;
}

async function cacheFirstStatic(request) {
  let cache;
  try { cache = await caches.open(CACHE_NAME); }
  catch (error) {
    console.warn("Could not open the Crown & Quarry static-library cache.", error);
    return fetch(request);
  }

  try {
    const cached = await cache.match(request);
    if (cached) return cached;
  } catch (error) {
    console.warn("Could not read the Crown & Quarry static-library cache.", error);
  }

  const response = await fetch(request);
  if (response.ok) {
    try { await cache.put(request, response.clone()); }
    catch (error) { console.warn("Could not cache a Crown & Quarry static library.", error); }
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (/^\/api(?:\/|$)/.test(url.pathname) || url.hostname === "trycloudflare.com" ||
      url.hostname.endsWith(".trycloudflare.com")) return;

  if (url.origin === SCOPE_URL.origin && APP_SHELL_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  if (isAllowedStaticLibrary(url)) event.respondWith(cacheFirstStatic(request));
});
