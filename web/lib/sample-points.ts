import type { HistoryItem, Standings } from "./points-data";
import { rank, tally, type Category } from "./points";
import { SAMPLE_INACTIVE, SAMPLE_PROFILES } from "./sample-people";

// Made-up points for guests (like graders), so the Points tab and check-in
// look and work like they do for members without showing anyone's real points.
// For the course only: after it, guests won't get Points at all.

export const SAMPLE_EVENT = { title: "Chapter Meeting", category: "chapter" as Category, points: 5 };

const entry = (id: string, category: Category, points: number, note: string, at: string): HistoryItem => ({
  id,
  category,
  points,
  note,
  at,
});

// A brother partway through the quarter: 75 points, with chapter, committee and social still to go.
const GUEST_HISTORY: HistoryItem[] = [
  entry("s-7", "service", 20, "Food bank volunteering", "2026-11-08T16:00:00Z"),
  entry("s-6", "committee", 5, "Product committee", "2026-10-28T23:30:00Z"),
  entry("s-5", "chapter", 5, "Chapter meeting", "2026-10-19T00:10:00Z"),
  entry("s-4", "committee", 5, "Product committee", "2026-10-14T23:30:00Z"),
  entry("s-3", "dues", 20, "Dues paid", "2026-10-06T17:00:00Z"),
  entry("s-2", "chapter", 5, "Chapter meeting", "2026-10-05T00:10:00Z"),
  entry("s-1", "membership", 15, "Rush info session", "2026-10-01T23:00:00Z"),
];

export const SAMPLE_TOTALS: Record<string, number> = {
  "sample-1": 115,
  "sample-2": 100,
  "sample-3": 95,
  "sample-4": 80,
  "sample-5": 75,
  "sample-6": 0, // inactive this quarter, so no points
  "sample-7": 45,
  "sample-9": 105,
  "sample-10": 90,
  "sample-11": 85,
  "sample-12": 70,
  "sample-13": 65,
  "sample-14": 55,
  "sample-15": 40,
  "sample-16": 20,
};

type Event = { title: string; category: Category; points: number };

/**
 * The guest's Points tab. `checkedIn`: they've checked in (to `event`, or the
 * chapter meeting). `totals`: the made-up brothers' totals with the guest's
 * adds; `name`: the guest's, for the leaderboard.
 */
export function sampleStandings(
  checkedIn: boolean,
  at: string | null,
  { event = SAMPLE_EVENT, totals = SAMPLE_TOTALS, name = "You" }: { event?: Event; totals?: Record<string, number>; name?: string } = {},
): Standings {
  const history = checkedIn
    ? [entry("s-guest", event.category, event.points, event.title, at ?? new Date().toISOString()), ...GUEST_HISTORY]
    : GUEST_HISTORY;
  const mine = tally(history);
  const ranked = rank([
    // Like the real leaderboard: brothers and the e-board, not pledges or anyone inactive.
    ...SAMPLE_PROFILES.filter((p) => (p.type === "brother" || p.type === "board") && !SAMPLE_INACTIVE.has(p.id)).map((p) => ({
      id: p.id,
      name: p.name,
      imageUrl: null,
      total: totals[p.id] ?? 0,
    })),
    { id: "you", name, imageUrl: null, total: mine.total },
  ]);
  return {
    mine,
    history,
    leaders: ranked.slice(0, 10),
    myRank: ranked.find((r) => r.id === "you") ?? null,
    inactive: false,
    pledge: false,
    failed: false,
  };
}

/** Sample brothers who've "checked in" on the sample code screen, a few minutes apart. */
export function sampleAttendees(now: number) {
  return SAMPLE_PROFILES.filter((p) => p.type !== "alumni" && !SAMPLE_INACTIVE.has(p.id))
    .slice(0, 5)
    .map((p, i) => ({ id: p.id, name: p.name, imageUrl: null as string | null, at: new Date(now - (i + 2) * 3 * 60_000).toISOString() }));
}
