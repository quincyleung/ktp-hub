import "server-only";
import { cacheLife } from "next/cache";
import { db } from "./supabase";
import type { Viewer } from "./viewer";

export type QuickLink = {
  key: "website" | "instagram" | "slack" | "messenger";
  label: string;
  href: string;
  appHref?: string; // on a phone, try the app first (Slack)
};

// Slack's app link. A link with the workspace's ID in it (app.slack.com/client/T…)
// opens that workspace; otherwise Slack opens to the last one used.
function slackApp(url: string): string {
  const team = /(?:\/client\/|[?&]team=)(T[A-Z0-9]+)/.exec(url)?.[1];
  return team ? `slack://open?team=${team}` : "slack://open";
}

// The profile menu's Quick links. The website and Instagram are public, so
// they live here. Slack and the Messenger chat are invite links, so they live
// in the database (chapter_links), not in the app's public code, and only
// members get them: this runs on the server, and guests' pages never include them.
const PUBLIC: QuickLink[] = [
  { key: "website", label: "KTP website", href: "https://uchicagoktp.com" },
  { key: "instagram", label: "Instagram", href: "https://www.instagram.com/uchicagoktp" },
];

const PRIVATE: { key: "slack" | "messenger"; label: string }[] = [
  { key: "slack", label: "Slack" },
  { key: "messenger", label: "Messenger chat" },
];

// They rarely change, so they're read at most every few minutes. A failure
// throws instead, so it isn't kept: the next page tries again.
async function privateLinks(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("minutes");
  const { data, error } = await db().from("chapter_links").select("key, url");
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.url as string]));
}

export async function quickLinks(viewer: Viewer | null): Promise<QuickLink[]> {
  if (!viewer || viewer.role === "guest") return PUBLIC;
  const urls = await privateLinks().catch((e: Error) => {
    console.error("Loading the chapter's links failed:", e.message);
    return {} as Record<string, string>;
  });
  return [
    ...PUBLIC,
    ...PRIVATE.filter((l) => urls[l.key]).map((l) => ({
      ...l,
      href: urls[l.key],
      ...(l.key === "slack" ? { appHref: slackApp(urls[l.key]) } : {}),
    })),
  ];
}
