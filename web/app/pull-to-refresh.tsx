"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { RefreshIcon } from "./icons";
import { Spinner } from "./spinner";

// Pull down from the top of a page to refresh it, like other apps. Only in the
// installed app: a browser already does this itself.
const PULL = 70; // how far (after easing) to pull before letting go refreshes
const MAX = 100;

export default function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const pulled = useRef(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;

    let start: { x: number; y: number } | null = null;
    let active = false;
    const set = (v: number) => {
      pulled.current = v;
      setPull(v);
    };
    const onStart = (e: TouchEvent) => {
      // Only from the very top, with one finger, and not over a popup.
      start =
        window.scrollY <= 0 && e.touches.length === 1 && !document.querySelector("dialog[open]")
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
          : null;
      active = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      const dx = Math.abs(e.touches[0].clientX - start.x);
      if (!active) {
        // A downward pull, not a sideways swipe (like the tab pills) or a scroll up.
        if (dy > 10 && dy > dx * 1.5 && window.scrollY <= 0) active = true;
        else if (dy < 0 || dx > 10) start = null;
        if (!active) return;
      }
      set(Math.min(MAX, dy * 0.5));
    };
    const onEnd = () => {
      if (active && pulled.current >= PULL) startTransition(() => router.refresh());
      start = null;
      active = false;
      set(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  if (!pending && pull === 0) return null;
  const ready = pull >= PULL;
  return (
    <div
      aria-hidden={!pending}
      role={pending ? "status" : undefined}
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center"
      style={{ top: `calc(env(safe-area-inset-top) + 3.5rem + ${pending ? 12 : Math.max(0, pull - 28)}px)` }}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface shadow-card ${
          ready || pending ? "text-accent" : "text-muted"
        }`}
        style={{ opacity: pending ? 1 : Math.min(1, pull / PULL) }}
      >
        {pending ? (
          <>
            <Spinner />
            <span className="sr-only">Refreshing</span>
          </>
        ) : (
          <span style={{ transform: `rotate(${(pull / PULL) * 270}deg)` }}>
            <RefreshIcon className="h-5 w-5" />
          </span>
        )}
      </span>
    </div>
  );
}
