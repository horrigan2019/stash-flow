/* Oh Stuffing — minimal offline shell cache. Never intercepts /api/* (vision stays network-only). */
const CACHE = "oh-stuffing-shell-v62";
const SHARE_CACHE = "oh-stuffing-share";
const SHELL = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/icon-32.png",
  "/icons/mascot-art.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/**
 * Phone Share menu → Oh Stuffing (manifest share_target). Keep what was shared
 * (a link, caption text or screenshots) for the page, then open the app.
 */
async function receiveShare(request) {
  const cache = await caches.open(SHARE_CACHE);
  try {
    const form = await request.formData();
    const text = ["title", "text", "url"].map((k) => form.get(k)).filter((v) => typeof v === "string" && v).join(" ");
    const files = form.getAll("images").filter((f) => f && typeof f === "object" && f.size).slice(0, 3);
    await Promise.all(files.map((f, i) => cache.put(`/shared/file-${i}`, new Response(f, { headers: { "content-type": f.type || "image/jpeg" } }))));
    await cache.put(
      "/shared/meta",
      new Response(JSON.stringify({ text, files: files.map((f) => ({ name: f.name, type: f.type })) }), {
        headers: { "content-type": "application/json" },
      })
    );
  } catch (e) {
    /* open the app anyway */
  }
  return Response.redirect("/?share-target=1", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method === "POST" && new URL(req.url).pathname === "/share-target") {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Vision / API must always hit the network (and POST is already skipped above).
  if (url.pathname.startsWith("/api/")) return;

  // The app page itself: always try the network first, so a new version shows
  // the first time the app is opened after an update. Cache is the offline fallback.
  if (req.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(url.pathname === "/index.html" ? "/index.html" : "/", copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(url.pathname === "/index.html" ? "/index.html" : "/").then((cached) => cached || caches.match("/index.html"))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && (url.pathname === "/" || url.pathname === "/index.html" || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/kitchen/") || url.pathname.endsWith(".webmanifest"))) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
