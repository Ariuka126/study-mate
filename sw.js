/*
  sw.js — the "service worker": a small helper that the browser keeps
  running next to Study Mate, even when you have no internet.

  What it does, in three steps:
  1. INSTALL: the first time you open the app online, it downloads a copy of
     every file the app needs (the page, styles, scripts, fonts, icons) and
     keeps them in a "cache" (a storage box on your phone).
  2. FETCH: every time the app asks for a file, the helper answers straight
     away from the cache. So the app opens instantly, and with no internet
     at all. At the same time, if you are online, it quietly fetches the
     newest version and puts that in the cache for NEXT time.
  3. ACTIVATE: when a new version of this file arrives, old caches are thrown
     away.

  Your homework and other data are NOT here. They live in localStorage
  (see js/data.js). This helper only stores the app's own files.

  When you change the app: bump VERSION below, so phones replace the old copy.
*/

const VERSION = "v2-1";
const CACHE = "study-mate-" + VERSION;

// Every file the app needs to open with no internet. Paths are relative to
// this file, so they work on GitHub Pages (…/study-mate/) and on localhost.
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/data.js",
  "./js/quick-add.js",
  "./js/pomodoro.js",
  "./js/app.js",
  "./fonts/inter-latin.woff2",
  "./fonts/space-grotesk-latin.woff2",
  "./fonts/noto-sans-mongolian-subset.woff2",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

// 1. INSTALL: download everything into the cache.
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(FILES); })
      .then(function () { return self.skipWaiting(); })    // start using the new helper straight away
  );
});

// 3. ACTIVATE: delete caches from older versions.
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        if (name.indexOf("study-mate-") === 0 && name !== CACHE) return caches.delete(name);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 2. FETCH: answer from the cache first, refresh the cache in the background.
self.addEventListener("fetch", function (event) {
  const request = event.request;
  // Only handle simple downloads of our own files.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      // ignoreSearch: "index.html?x=1" still counts as index.html.
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        const fresh = fetch(request).then(function (response) {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        }).catch(function () {
          // No internet. If we have nothing saved, at least show the app's page.
          return cached || (request.mode === "navigate" ? cache.match("./index.html") : undefined);
        });
        if (cached) {
          event.waitUntil(fresh.catch(function () {}));   // let the refresh finish in the background
          return cached;
        }
        return fresh;
      });
    })
  );
});
