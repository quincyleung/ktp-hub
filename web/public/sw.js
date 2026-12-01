// KTP Hub service worker: shows push notifications and opens the app on tap.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  // iPhone turns push off for sites that receive a push without showing
  // a notification, so always show one. Copies of the app that are open
  // refresh, so the new post shows up there too (see live-refresh.tsx).
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || "KTP Hub", {
        body: data.body || "",
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        data: { url: data.url || "/" },
      }),
      self.clients
        .matchAll({ type: "window" })
        .then((windows) => windows.forEach((w) => w.postMessage({ type: "ktp:refresh" }))),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only ever opens a page of the app itself; anything else opens Home.
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : new URL("/", self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ("navigate" in open) await open.navigate(url);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
