"use client";

import { useEffect, useRef } from "react";
import { markRead } from "./post-actions";

/** On a post's page: marks it read once it's open. Shows nothing. */
export default function MarkRead({ postId }: { postId: string }) {
  useEffect(() => {
    void markRead([postId]);
  }, [postId]);
  return null;
}

// Scrolled past in Notifications: saved together, a moment later.
const queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
function flush() {
  const ids = [...queue];
  queue.clear();
  if (ids.length) void markRead(ids);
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
