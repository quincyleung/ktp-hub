import "server-only";
import { connection } from "next/server";
import { getScope } from "./audience";
import { notOver, type CalendarItem } from "./calendar-feed";
import { getGoogleEvents } from "./gcal";
import { isCategory, rank, tally, type Category, type LeaderRow, type Tally } from "./points";
import { compareQuarters, quarterOf } from "./quarters";
import { memberType } from "./roles";
import { meetingMatch } from "./rsvp";
import { db } from "./supabase";
import { dayKey } from "./time";
import type { Viewer } from "./viewer";

/** Where an entry came from: a check-in, the sheet import, dues marked paid, or added by the board. */
export type Source = "checkin" | "sheet" | "dues" | "board";

export type HistoryItem = {
  id: string;
  category: Category;
  points: number;
  note: string | null;
  at: string;
  source?: Source;
};

export type Standings = {
  mine: Tally | null; // null for someone not on the roster
  inactive: boolean; // they're inactive this quarter: not ranked, and 100 points isn't required
  pledge: boolean; // pledges only pay dues: not ranked, and 100 points isn't required
  history: HistoryItem[];
  leaders: LeaderRow[]; // the top 10
  myRank: LeaderRow | null;
  failed: boolean;
};

export type CheckinSummary = {
  id: string;
  title: string;
  category: Category;
  points: number;
  startsAt: string;
  endsAt: string;
  count: number;
  createdBy: string | null;
};

type PointRow = {
  id: string;
  member_id: string;
  category: string;
  points: number;
  note: string | null;
  created_at: string;
  checkin_id?: string | null;
  created_by?: string | null;
};

export async function currentQuarter(): Promise<string> {
  await connection();
  return quarterOf(new Date());
}

/** Quarters that have points, plus this one, oldest first. */
export async function getQuarters(): Promise<string[]> {
  const now = await currentQuarter();
  const { data, error } = await db().from("points").select("quarter").limit(10000);
  if (error) console.error("Loading quarters failed:", error.message);
  const all = new Set([now, ...(data ?? []).map((r) => r.quarter as string)]);
  return [...all].filter((q) => compareQuarters(q, now) <= 0).sort(compareQuarters);
}

/** Who the board marked inactive for a quarter. */
export async function getInactive(quarter: string): Promise<Set<string>> {
  const { data, error } = await db().from("inactive_members").select("member_id").eq("quarter", quarter);
  if (error) console.error("Loading inactive members failed:", error.message);
  return new Set((data ?? []).map((r) => r.member_id as string));
}

/** Everyone's totals for a quarter, the top 10, and one member's own points. */
export async function getStandings(quarter: string, memberId: string | null): Promise<Standings> {
  const [points, members, inactive] = await Promise.all([
    db()
      .from("points")
      .select("id, member_id, category, points, note, created_at, checkin_id, created_by")
      .eq("quarter", quarter)
      .order("created_at", { ascending: false })
      .limit(10000),
    db().from("members").select("id, name, image_url, role, status"),
    getInactive(quarter),
  ]);
  if (points.error) console.error("Loading points failed:", points.error.message);
  if (members.error) console.error("Loading members failed:", members.error.message);

  const rows = (points.data ?? []) as PointRow[];
  const byMember = new Map<string, PointRow[]>();
  for (const r of rows) byMember.set(r.member_id, [...(byMember.get(r.member_id) ?? []), r]);

  // Only brothers are ranked: not alumni, pledges (they only pay dues), or
  // brothers inactive this quarter.
  const typeOf = (m: { role: unknown; status: unknown }) => memberType(m.role as string, m.status as string | null);
  const me = memberId ? (members.data ?? []).find((m) => m.id === memberId) : undefined;
  const ranked = rank(
    (members.data ?? [])
      .filter((m) => ["brother", "board"].includes(typeOf(m)) && !inactive.has(m.id as string))
      .map((m) => ({
        id: m.id as string,
        name: m.name as string,
        imageUrl: (m.image_url as string | null) ?? null,
        total: tally(byMember.get(m.id as string) ?? []).total,
      })),
  );

  const mine = memberId ? byMember.get(memberId) ?? [] : null;
  return {
    mine: mine ? tally(mine) : null,
    inactive: !!memberId && inactive.has(memberId),
    pledge: !!me && typeOf(me) === "pledge",
    history: (mine ?? []).filter((r) => isCategory(r.category)).map(toHistory),
    leaders: ranked.slice(0, 10),
    myRank: ranked.find((r) => r.id === memberId) ?? null,
    failed: !!(points.error || members.error),
  };
}

const toHistory = (r: PointRow): HistoryItem => ({
  id: r.id,
  category: r.category as Category,
  points: r.points,
  note: r.note,
  at: r.created_at,
  // The sheet import is the only thing with no one behind it.
  source: r.checkin_id ? "checkin" : !r.created_by ? "sheet" : r.category === "dues" ? "dues" : "board",
});

/**
 * Points the board gave them, or dues marked paid, newest first: for the
 * notifications list. Check-ins aren't here (they see those the moment they
 * scan), and neither is the start-of-quarter sheet import.
 */
export async function getPointUpdates(memberId: string | null, limit = 20): Promise<HistoryItem[]> {
  if (!memberId) return [];
  const { data, error } = await db()
    .from("points")
    .select("id, member_id, category, points, note, created_at, checkin_id, created_by")
    .eq("member_id", memberId)
    .is("checkin_id", null)
    .not("created_by", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) console.error("Loading point updates failed:", error.message);
  return ((data ?? []) as PointRow[]).filter((r) => isCategory(r.category)).map(toHistory);
}

/** One member's total for a quarter (shown right after they check in). */
export async function getTotal(memberId: string, quarter: string): Promise<number | null> {
  const { data, error } = await db()
    .from("points")
    .select("category, points")
    .eq("member_id", memberId)
    .eq("quarter", quarter);
  if (error) return null;
  return tally(data ?? []).total;
}

/** Check-ins in a quarter, newest first. Committee leads only see their own. */
export async function getCheckins(quarter: string, onlyBy: string | null = null): Promise<CheckinSummary[]> {
  let query = db()
    .from("checkins")
    // "attendees": the count of points rows, named so it doesn't clash with the points column.
    .select("id, title, category, points, starts_at, ends_at, created_by, attendees:points(count)")
    .eq("quarter", quarter)
    .order("starts_at", { ascending: false })
    .limit(200);
  if (onlyBy) query = query.eq("created_by", onlyBy);
  const { data, error } = await query;
  if (error) console.error("Loading check-ins failed:", error.message);
  return (data ?? []).map((c) => ({
    id: c.id as string,
    title: c.title as string,
    category: c.category as Category,
    points: c.points as number,
    startsAt: c.starts_at as string,
    endsAt: c.ends_at as string,
    createdBy: (c.created_by as string | null) ?? null,
    count: (c.attendees as unknown as { count: number }[] | null)?.[0]?.count ?? 0,
  }));
}

/** Run a check-in lists the coming week's events; later ones, up to this far out, by day. */
export const CHECKIN_SOON_DAYS = 7;
export const CHECKIN_DAYS_AHEAD = 60;

/**
 * Timed events on the chapter calendar that aren't over, from today to
 * CHECKIN_DAYS_AHEAD days out: what a check-in can be for (only these).
 */
export async function getCheckinEvents(load: () => Promise<CalendarItem[]> = getGoogleEvents): Promise<CalendarItem[]> {
  await connection();
  const now = new Date();
  const last = dayKey(new Date(now.getTime() + CHECKIN_DAYS_AHEAD * 24 * 60 * 60 * 1000));
  const events = await load();
  return events.filter((e) => !e.allDay && e.end && e.day <= last && notOver(e, now));
}

/**
 * What a committee lead can run a check-in for: only meetings of the
 * committees they lead (an event counts as the committee its title matches best).
 */
export async function ledMeetings(events: CalendarItem[], viewer: Viewer): Promise<CalendarItem[]> {
  const { leads } = await getScope(viewer);
  if (leads.length === 0 || events.length === 0) return [];
  const { data, error } = await db().from("committees").select("id, name, aliases").eq("quarter", quarterOf(new Date()));
  if (error) {
    console.error("Loading committees for a lead's check-ins failed:", error.message);
    return [];
  }
  const committees = (data ?? []) as { id: string; name: string; aliases: string[] | null }[];
  const mine = new Set(leads);
  return events.filter((e) => {
    let best: string | null = null;
    let bestScore = 0;
    for (const c of committees) {
      const score = meetingMatch(e.title, [c.name, ...(c.aliases ?? [])]);
      if (score > bestScore) [best, bestScore] = [c.id, score];
    }
    return best !== null && mine.has(best);
  });
}

export type BrotherRow = {
  id: string;
  name: string;
  imageUrl: string | null;
  total: number;
  paid: boolean;
  inactive: boolean; // this quarter
  pledge: boolean; // only pays dues; listed apart from the brothers
};

/** Board: every brother and pledge (not alumni) A to Z, with this quarter's total and whether they've paid dues. */
export async function getBrothers(quarter: string): Promise<{ people: BrotherRow[]; failed: boolean }> {
  const [members, points, inactive] = await Promise.all([
    db().from("members").select("id, name, image_url, role, status").order("name", { ascending: true }),
    db().from("points").select("member_id, category, points").eq("quarter", quarter).limit(10000),
    getInactive(quarter),
  ]);
  if (members.error) console.error("Loading members failed:", members.error.message);
  if (points.error) console.error("Loading points failed:", points.error.message);
  const byMember = new Map<string, { category: string; points: number }[]>();
  for (const r of points.data ?? []) {
    const id = r.member_id as string;
    byMember.set(id, [...(byMember.get(id) ?? []), { category: r.category as string, points: r.points as number }]);
  }
  return {
    people: (members.data ?? [])
      .filter((m) => memberType(m.role as string, m.status as string | null) !== "alumni")
      .map((m) => {
        const mine = byMember.get(m.id as string) ?? [];
        return {
          id: m.id as string,
          name: m.name as string,
          imageUrl: (m.image_url as string | null) ?? null,
          total: tally(mine).total,
          paid: mine.some((r) => r.category === "dues"),
          inactive: inactive.has(m.id as string),
          pledge: memberType(m.role as string, m.status as string | null) === "pledge",
        };
      }),
    failed: !!(members.error || points.error),
  };
}

export type BoardEntry = HistoryItem & { name: string; memberId: string };

/**
 * Points the board added by hand this quarter (dues too), newest first. Not
 * check-ins, or the import from the sheet (which has no board member behind it).
 */
export async function getBoardEntries(quarter: string): Promise<BoardEntry[]> {
  const { data, error } = await db()
    .from("points")
    .select("id, member_id, category, points, note, created_at, members!points_member_id_fkey(name)")
    .eq("quarter", quarter)
    .is("checkin_id", null)
    .not("created_by", "is", null)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) console.error("Loading board entries failed:", error.message);
  return (data ?? []).map((r) => ({
    id: r.id as string,
    category: r.category as Category,
    points: r.points as number,
    note: (r.note as string | null) ?? null,
    at: r.created_at as string,
    name: ((r.members as unknown as { name: string } | null)?.name ?? "Someone") as string,
    memberId: r.member_id as string,
  }));
}
