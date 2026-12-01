// Show Pilot service worker (job 73, "On the road" stage 9).
//
// Only one job: let the app open with no signal. Pages load from the
// network first and fall back to the last copy of the app; the built files
// under /assets/ (their names change on every deploy) are kept once fetched.
// Nothing else is touched: no API calls, no Supabase, no other sites. The
// app keeps its own copy of the day sheet, contacts and guest list.

const VERSION = "sp-shell-v7";
const SHELL = ["/", "/index.html", "/site.webmanifest", "/app-icon-192.png?v=6", "/app-icon-512.png?v=6", "/badge-96.png?v=5"];
const BADGE_KEY = "/__sp-badge-count"; // job 479: unread alerts, for the Home Screen badge

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "sp-badge").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Pages: the network, else the last copy of the app.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(VERSION).then((c) => c.put("/index.html", res.clone()));
          return res;
        })
        .catch(() => caches.match("/index.html").then((r) => r || caches.match("/")))
    );
    return;
  }

  // Built files: keep them once fetched.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});

// Lock-screen alerts (job 305): show what send-push sent. The payload is
// { title, body, url, tag }; the same tag replaces an older alert.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Show Pilot", body: event.data ? event.data.text() : "" }; }
  const title = d.title || "Show Pilot";
  event.waitUntil(Promise.all([
    // The phone draws the alert itself (its own card and text color); the
    // black and green Show Pilot icon is what it shows (job 479). Android's
    // status bar takes a plain white silhouette (badge). "ShowPilot" is the
    // bold top line and the message sits under it (Jay 2026-12-01). iPhones
    // still add their own "from ShowPilot" line; apps can't remove it.
    self.registration.showNotification("ShowPilot", {
      body: [d.title, d.body].filter(Boolean).join("\n"),
      tag: d.tag || undefined,
      renotify: !!d.tag,
      icon: "/app-icon-192.png?v=6",
      badge: "/badge-96.png?v=5",
      data: { url: d.url || "/" },
    }),
    // Show Pilot open on screen: the black banner too (job 479).
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) =>
      list.forEach((c) => c.postMessage({ type: "sp-alert", title, body: d.body || "", url: d.url || "/" }))),
    // The number on the Home Screen icon (job 479).
    bumpBadge(1),
  ]));
});

// Unread alerts on the Home Screen icon (job 479). Kept in a tiny cache
// entry so it survives the worker stopping; the app clears it when opened.
async function readBadge() {
  try {
    const hit = await (await caches.open("sp-badge")).match(BADGE_KEY);
    return hit ? Number(await hit.text()) || 0 : 0;
  } catch { return 0; }
}
async function writeBadge(n) {
  try { await (await caches.open("sp-badge")).put(BADGE_KEY, new Response(String(n))); } catch { /* no cache */ }
  try {
    if (n > 0 && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
    else if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
  } catch { /* no badges on this phone */ }
}
async function bumpBadge(by) { await writeBadge(Math.max(0, (await readBadge()) + by)); }

self.addEventListener("message", (event) => {
  if (event.data?.type === "sp-clear-badge") event.waitUntil(writeBadge(0));
});

// Tapping an alert (or a reminder) opens Show Pilot at its page.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => "focus" in c);
      if (open) return open.focus().then((c) => (c && "navigate" in c ? c.navigate(url) : c)).catch(() => self.clients.openWindow(url));
      return self.clients.openWindow(url);
    })
  );
});
