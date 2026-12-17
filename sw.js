const CACHE_NAME = "zilingdao-v13";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon.ico",
  "./assets/momo.svg",
  "./assets/illustrations/u1.webp",
  "./assets/illustrations/u2.webp",
  "./assets/illustrations/u3.webp",
  "./assets/illustrations/u4.webp",
  "./assets/illustrations/u5.webp",
  "./assets/illustrations/u6.webp",
  "./assets/illustrations/u7.webp",
  "./assets/illustrations/u8.webp",
  "./assets/illustrations/u9.webp",
  "./assets/illustrations/u10.webp",
  "./assets/illustrations/u11.webp",
  "./assets/illustrations/u12.webp",
  "./assets/illustrations/u13.webp",
  "./assets/illustrations/u14.webp",
  "./assets/illustrations/u15.webp",
  "./assets/illustrations/u16.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const freshFirst =
    request.mode === "navigate" ||
    ["document", "script", "style", "manifest"].includes(request.destination) ||
    /\/(index\.html|app\.js|data\.js|styles\.css|manifest\.webmanifest)$/.test(url.pathname);

  if (freshFirst) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === "navigate") return caches.match("./index.html");
            return Response.error();
          })
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === "navigate") return caches.match("./index.html");
          return Response.error();
        });
    })
  );
});
