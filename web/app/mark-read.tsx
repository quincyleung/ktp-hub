"use client";

import { useEffect } from "react";
import { markRead } from "./post-actions";

/** On a post's page: marks it read once it's open. Shows nothing. */
export default function MarkRead({ postId }: { postId: string }) {
  useEffect(() => {
    void markRead(postId);
  }, [postId]);
  return null;
}
