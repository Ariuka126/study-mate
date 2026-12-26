/*
  sw.js — the "service worker": a small helper that the browser keeps
  running next to Study Mate, even when you have no internet.

  What it does, in three steps:
  1. INSTALL: the first time you open the app online, it downloads a copy of
     every file the app needs (the page, styles, scripts, fonts, icons) and
     keeps them in a "cache" (a storage box on your phone).
  2. FETCH: every time the app asks for a file, the helper answers straight
     away from the cache. So the app opens instantly, and with no internet
     at all. New versions arrive all together (step 1), never file by file,
     so an old page can never end up with a new script.
  3. ACTIVATE: when a new version of this file arrives, old caches are thrown
     away.

  Your homework and other data are NOT here. They live in localStorage
  (see js/data.js). This helper only stores the app's own files.

  When you change the app: bump VERSION below, so phones replace the old copy.
*/

const VERSION = "v3-4";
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
  "./js/planner.js",
  "./js/calendar.js",
  "./js/sky.js",
  "./js/app.js",
  "./js/today.js",
  "./js/week.js",
  "./js/report.js",
  "./js/progress.js",
  "./js/plan.js",
  "./fonts/onest-latin.woff2",
  "./fonts/onest-cyrillic.woff2",
  "./fonts/onest-cyrillic-ext.woff2",
  "./fonts/unbounded-ascii.woff2",
  "./fonts/noto-sans-mongolian-subset.woff2",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

// 1. INSTALL: download everything into the cache.
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { 
        // "reload" skips the browser's own short memory, so nothing old slips in.
        return cache.addAll(FILES.map(function (f) { return new Request(f, { cache: "reload" }); }));
      })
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

// 2. FETCH: answer from the cache first, and from the internet if it is not there.
self.addEventListener("fetch", function (event) {
  const request = event.request;
  // Only handle simple downloads of our own files.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      // ignoreSearch: "index.html?x=1" still counts as index.html.
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return fetch(request).catch(function (err) {
          // No internet. If you were opening the app, show its page.
          if (request.mode === "navigate") return cache.match("./index.html");
          throw err;
        });
      });
    })
  );
});
