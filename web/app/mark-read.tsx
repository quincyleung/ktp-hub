"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { markRead } from "./post-actions";

// Announcements read on this visit, so the bell's dot goes away right away
// instead of at the next refresh.
const readHere = new Set<string>();
const READ_EVENT = "ktp:posts-read";

function saveRead(ids: string[]) {
  for (const id of ids) readHere.add(id);
  window.dispatchEvent(new Event(READ_EVENT));
  void markRead(ids);
}

function subscribeRead(onChange: () => void) {
  window.addEventListener(READ_EVENT, onChange);
  return () => window.removeEventListener(READ_EVENT, onChange);
}

/** Whether any of these announcements is still unread (not read on this visit either). */
export function useAnyUnread(ids: string[]): boolean {
  return useSyncExternalStore(
    subscribeRead,
    () => ids.some((id) => !readHere.has(id)),
    () => ids.length > 0,
  );
}

/** On a post's page: marks it read once it's open. Shows nothing. */
export default function MarkRead({ postId }: { postId: string }) {
  useEffect(() => {
    saveRead([postId]);
  }, [postId]);
  return null;
}

// Scrolled past in Notifications: saved together, a moment later.
const queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
function flush() {
  const ids = [...queue];
  queue.clear();
  if (ids.length) saveRead(ids);
}

/**
 * At the bottom of an unread announcement in Notifications (which shows the
 * whole thing): once you've scrolled to it, the announcement counts as read.
 */
export function ReadWhenSeen({ postId }: { postId: string }) {
  const end = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      queue.add(postId);
      clearTimeout(timer);
      timer = setTimeout(flush, 1000);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [postId]);
  return <span ref={end} aria-hidden="true" className="block h-px" />;
}
