"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

// Pages pick up new posts without a reload: when a notification arrives (the
// service worker says so), when the app comes back after a while, and every
// minute while Home or a list of posts is open.
const LIVE_PAGES = new Set(["/", "/notifications", "/announcements"]);
const EVERY = 60_000;
const AWAY = 30_000; // back after at least this long: refresh

export default function LiveRefresh() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "ktp:refresh") router.refresh();
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);

    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt !== null && Date.now() - hiddenAt > AWAY) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const timer = LIVE_PAGES.has(pathname)
      ? setInterval(() => {
          if (document.visibilityState === "visible") router.refresh();
        }, EVERY)
      : undefined;

    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(timer);
    };
  }, [router, pathname]);

  return null;
}
