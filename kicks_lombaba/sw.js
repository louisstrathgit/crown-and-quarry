/* NAIROlab PWA service worker: makes the app installable and lets it open offline.
   Copy this file as it is, next to index.html. You don't need to edit it.
   (Only if your teacher says so: change VERSION to clear the saved copy of the app.) */
const VERSION = "1";

// Each app's caches are named after its own address, so apps on one website never touch each other's.
const PREFIX = "nairolab:" + new URL(self.registration.scope).pathname + ":";
const CACHE = PREFIX + VERSION;

const APP_FILES = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];

// Libraries and fonts from other websites: saved after the first load, so the app opens offline.
const LIBRARY_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function keep(request, response) {
  if (response.ok || response.type === "opaque") {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;                 // the AI's requests go straight to the server
  const url = new URL(request.url);

  // The app's own files: always ask the website first, so a new upload shows up straight away.
  // Use the saved copy only when the phone is offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then((response) => keep(request, response))
        .catch(() => caches.match(request, { ignoreSearch: true }))
    );
    return;
  }

  // Libraries (sql.js at a fixed version, fonts): the saved copy first, the internet if there is none.
  if (LIBRARY_HOSTS.includes(url.hostname)) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => keep(request, response))));
    return;
  }

  // Everything else (the trycloudflare.com AI server, pictures from other websites) is left alone.
});
