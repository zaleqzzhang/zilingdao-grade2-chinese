const CACHE_NAME = "zilingdao-v18";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./data.js",
  "./audio.js",
  "./lessons.js",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon.ico",
  "./assets/momo.svg",
  "./assets/illustrations/u1.webp?v=2",
  "./assets/illustrations/u2.webp?v=2",
  "./assets/illustrations/u3.webp?v=2",
  "./assets/illustrations/u4.webp?v=2",
  "./assets/illustrations/u5.webp?v=2",
  "./assets/illustrations/u6.webp?v=2",
  "./assets/illustrations/u7.webp?v=2",
  "./assets/illustrations/u8.webp?v=2",
  "./assets/illustrations/u9.webp?v=2",
  "./assets/illustrations/u10.webp?v=2",
  "./assets/illustrations/u11.webp?v=2",
  "./assets/illustrations/u12.webp?v=2",
  "./assets/illustrations/u13.webp?v=2",
  "./assets/illustrations/u14.webp?v=2",
  "./assets/illustrations/u15.webp?v=2",
  "./assets/illustrations/u16.webp?v=2",
  "./assets/audio/music/map.mp3",
  "./assets/audio/music/focus.mp3",
  "./assets/audio/sfx/click.mp3",
  "./assets/audio/sfx/open.mp3",
  "./assets/audio/sfx/pop.mp3",
  "./assets/audio/sfx/flip.mp3",
  "./assets/audio/sfx/correct.mp3",
  "./assets/audio/sfx/wrong.mp3",
  "./assets/audio/sfx/reward.mp3",
  "./assets/audio/sfx/win.mp3",
  "./assets/audio/narrations/u1.mp3?v=2",
  "./assets/audio/narrations/u2.mp3?v=2",
  "./assets/audio/narrations/u3.mp3?v=2",
  "./assets/audio/narrations/u4.mp3?v=2",
  "./assets/audio/narrations/u5.mp3?v=2",
  "./assets/audio/narrations/u6.mp3?v=2",
  "./assets/audio/narrations/u7.mp3?v=2",
  "./assets/audio/narrations/u8.mp3?v=2",
  "./assets/audio/narrations/u9.mp3?v=2",
  "./assets/audio/narrations/u10.mp3?v=2",
  "./assets/audio/narrations/u11.mp3?v=2",
  "./assets/audio/narrations/u12.mp3?v=2",
  "./assets/audio/narrations/u13.mp3?v=2",
  "./assets/audio/narrations/u14.mp3?v=2",
  "./assets/audio/narrations/u15.mp3?v=2",
  "./assets/audio/narrations/u16.mp3?v=2",
  "./assets/audio/voice/welcome.mp3?v=2",
  "./assets/audio/voice/map_idle.mp3?v=2",
  "./assets/audio/voice/quiz_intro.mp3?v=2",
  "./assets/audio/voice/correct_1.mp3?v=2",
  "./assets/audio/voice/correct_2.mp3?v=2",
  "./assets/audio/voice/correct_3.mp3?v=2",
  "./assets/audio/voice/wrong_1.mp3?v=2",
  "./assets/audio/voice/wrong_2.mp3?v=2",
  "./assets/audio/voice/combo.mp3?v=2",
  "./assets/audio/voice/stage_complete.mp3?v=2",
  "./assets/audio/voice/perfect.mp3?v=2",
  "./assets/audio/voice/level_up.mp3?v=2",
  "./assets/audio/voice/feed.mp3?v=2",
  "./assets/audio/voice/pet_pat.mp3?v=2",
  "./assets/audio/voice/wrong_empty.mp3?v=2",
  "./assets/audio/voice/wrong_review.mp3?v=2",
  "./assets/audio/voice/daily_done.mp3?v=2",
  "./assets/audio/voice/encouragement.mp3?v=2"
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
    /\/(index\.html|app\.js|data\.js|audio\.js|lessons\.js|styles\.css|manifest\.webmanifest)$/.test(url.pathname);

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
