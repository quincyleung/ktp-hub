import "server-only";
import { connection } from "next/server";
import { notOver, type CalendarItem } from "./calendar-feed";
import { quarterOf } from "./quarters";
import { GUEST_PROFILE_ID } from "./guest";
import { committeeCore, meetingMatch, withoutCommittee, type CommitteeTag, type RsvpPerson, type RsvpSummary } from "./rsvp";
import { SAMPLE_LEADS, sampleRsvps } from "./sample-people";
import { db } from "./supabase";
import type { Viewer } from "./viewer";

// RSVPs and committees, read for the person looking. Guests' answers and
// committee joins only count for themselves, and guests see made-up names, never real ones.

type RsvpRow = {
  event_id: string;
  user_id: string;
  member_id: string | null;
  going: boolean;
  reason: string | null;
  updated_at: string;
  members: { name: string; image_url: string | null } | null;
};

/** The board and committee leads also see who can't go. */
export const seesCantGo = (viewer: Viewer) => viewer.role === "board" || viewer.role === "lead";

const person = (r: RsvpRow): RsvpPerson => ({
  id: r.member_id!,
  name: r.members?.name ?? "Someone",
  imageUrl: r.members?.image_url ?? null,
});

async function loadRsvps(ids: string[]): Promise<RsvpRow[]> {
  const rows: RsvpRow[] = [];
  // Filters go in the URL, so ask in batches.
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db()
      .from("rsvps")
      .select("event_id, user_id, member_id, going, reason, updated_at, members!rsvps_member_id_fkey(name, image_url)")
      .in("event_id", ids.slice(i, i + 50));
    if (error) console.error("Loading RSVPs failed:", error.message);
    rows.push(...((data ?? []) as unknown as RsvpRow[]));
  }
  return rows;
}

export function summarize(rows: RsvpRow[], viewer: Viewer, eventId: string): RsvpSummary {
  const guest = viewer.role === "guest";
  // Members' answers, plus your own if you're a guest.
  const counted = rows.filter((r) => r.member_id || r.user_id === viewer.userId);
  const byName = (a: RsvpPerson, b: RsvpPerson) => a.name.localeCompare(b.name);
  const mine = rows.find((r) => r.user_id === viewer.userId);
  if (guest) {
    // Made-up brothers' answers, plus the guest's own, shown like the board sees them.
    const sample = sampleRsvps(eventId);
    const you = { id: GUEST_PROFILE_ID, name: viewer.name || "You", imageUrl: null };
    const going = [...sample.going, ...(mine?.going ? [you] : [])].sort(byName);
    return {
      going: going.length,
      mine: mine?.going ?? null,
      myReason: mine && !mine.going ? mine.reason : null,
      goingPeople: going,
      cantGo: [...sample.cantGo, ...(mine && !mine.going ? [{ ...you, reason: mine.reason }] : [])].sort(byName),
    };
  }
  return {
    going: counted.filter((r) => r.going).length,
    mine: mine?.going ?? null,
    myReason: mine && !mine.going ? mine.reason : null,
    goingPeople: counted.filter((r) => r.going && r.member_id).map(person).sort(byName),
    cantGo: seesCantGo(viewer)
      ? counted
          .filter((r) => !r.going && r.member_id)
          .map((r) => ({ ...person(r), reason: r.reason }))
          .sort(byName)
      : null,
  };
}

export type Committee = {
  id: string;
  name: string;
  aliases: string[]; // other names it goes by on the calendar
  leads: RsvpPerson[]; // who leads it (the board picks them); made-up for guests
  members: RsvpPerson[]; // who joined, plus its leads (they're in it automatically); empty for guests
  count: number; // members, plus you if you're a guest who joined
  mine: boolean; // you joined it, or you lead it
  leading: boolean; // you lead it, so you're in it for good
};

/** A made-up member count for guests, the same each time for a committee: 3 to 9. */
const sampleCount = (name: string) => 3 + ([...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 7);

/** This quarter's committees, A to Z, with who's on each. */
export async function getCommittees(viewer: Viewer, at?: Date): Promise<{ committees: Committee[]; failed: boolean }> {
  await connection();
  const now = at ?? new Date();
  const { data, error } = await db()
    .from("committees")
    .select(
      "id, name, aliases, committee_members(user_id, member_id, members!committee_members_member_id_fkey(name, image_url)), committee_leads(member_id, members!committee_leads_member_id_fkey(name, image_url))",
    )
    .eq("quarter", quarterOf(now))
    .order("name");
  if (error) console.error("Loading committees failed:", error.message);
  type Row = {
    id: string;
    name: string;
    aliases: string[] | null;
    committee_leads: { member_id: string; members: { name: string; image_url: string | null } | null }[];
    committee_members: { user_id: string; member_id: string | null; members: { name: string; image_url: string | null } | null }[];
  };
  const guest = viewer.role === "guest";
  const committees = ((data ?? []) as unknown as Row[]).map((c, i) => {
    const counted = c.committee_members.filter((m) => m.member_id || m.user_id === viewer.userId);
    // Leads are in their committee whether or not they tapped Join.
    const joinedIds = new Set(counted.map((m) => m.member_id).filter(Boolean));
    const leadsOnly = (c.committee_leads ?? []).filter((l) => !joinedIds.has(l.member_id));
    const leading = !!viewer.memberId && (c.committee_leads ?? []).some((l) => l.member_id === viewer.memberId);
    return {
      id: c.id,
      name: c.name,
      aliases: c.aliases ?? [],
      // Guests: one made-up lead per committee.
      leads: guest
        ? SAMPLE_LEADS.slice(i, i + 1).map((p) => ({ id: p.id, name: p.name, imageUrl: p.imageUrl }))
        : (c.committee_leads ?? [])
            .map((l) => ({ id: l.member_id, name: l.members?.name ?? "Someone", imageUrl: l.members?.image_url ?? null }))
            .sort((a, b) => a.name.localeCompare(b.name)),
      members: guest
        ? []
        : [
            ...counted
              .filter((m) => m.member_id)
              .map((m) => ({ id: m.member_id!, name: m.members?.name ?? "Someone", imageUrl: m.members?.image_url ?? null })),
            ...leadsOnly.map((l) => ({ id: l.member_id, name: l.members?.name ?? "Someone", imageUrl: l.members?.image_url ?? null })),
          ].sort((a, b) => a.name.localeCompare(b.name)),
      // Guests see a made-up number (plus themselves), not the real one.
      count: guest
        ? sampleCount(c.name) + (c.committee_members.some((m) => m.user_id === viewer.userId) ? 1 : 0)
        : counted.length + leadsOnly.length,
      mine: leading || c.committee_members.some((m) => m.user_id === viewer.userId),
      leading,
    };
  });
  return { committees, failed: !!error };
}

/**
 * Adds this quarter's committees from the calendar: each meeting with
 * "Committee" in its title that no committee matches yet.
 */
export async function addCalendarCommittees(events: CalendarItem[]): Promise<void> {
  await connection();
  const quarter = quarterOf(new Date());
  const { data, error } = await db().from("committees").select("name, aliases").eq("quarter", quarter);
  if (error) {
    console.error("Checking the calendar's committees failed:", error.message);
    return;
  }
  const known = (data ?? []).map((c) => [c.name as string, ...((c.aliases as string[] | null) ?? [])]);
  const found = new Map<string, string>();
  for (const e of events) {
    if (quarterOf(new Date(e.start)) !== quarter || !/\bcommittee\b/i.test(e.title)) continue;
    if (known.some((names) => meetingMatch(e.title, names) > 0)) continue;
    const name = withoutCommittee(e.title).slice(0, 60).trim();
    const core = committeeCore(name);
    if (core && !found.has(core)) found.set(core, name);
  }
  for (const name of found.values()) {
    const { error } = await db().from("committees").insert({ quarter, name });
    // 23505: someone else's visit added it a moment ago.
    if (error && error.code !== "23505") console.error(`Adding the ${name} committee failed:`, error.message);
  }
}

/** The committee whose meeting this is, if any (the closest match). */
export function committeeOf(title: string, committees: Committee[]): CommitteeTag | null {
  let best: Committee | null = null;
  let bestScore = 0;
  for (const c of committees) {
    const score = meetingMatch(title, [c.name, ...c.aliases]);
    if (score > bestScore) [best, bestScore] = [c, score];
  }
  return best ? { id: best.id, name: best.name, mine: best.mine, members: best.count } : null;
}

// RSVPs go on Google Calendar events that aren't over. (Board posts of
// the old "event" kind open their own page instead.)
const takesRsvps = (item: CalendarItem, now: Date) => item.source === "google" && notOver(item, now);

/**
 * Calendar events with RSVPs (on events that aren't over) and their
 * committee (if it's a committee meeting), for the person looking.
 */
export async function withRsvps(items: CalendarItem[], viewer: Viewer, now: Date): Promise<CalendarItem[]> {
  const open = items.filter((i) => takesRsvps(i, now));
  const [rows, { committees }] = await Promise.all([
    loadRsvps([...new Set(open.map((i) => i.id))]),
    getCommittees(viewer, now),
  ]);
  const byEvent = new Map<string, RsvpRow[]>();
  for (const r of rows) byEvent.set(r.event_id, [...(byEvent.get(r.event_id) ?? []), r]);
  return items.map((item) => ({
    ...item,
    rsvp: takesRsvps(item, now) ? summarize(byEvent.get(item.id) ?? [], viewer, item.id) : undefined,
    committee: committeeOf(item.title, committees),
  }));
}

/** Who said they can't go to this event: their reminder push is skipped. */
export async function cantGoEmails(eventId: string): Promise<Set<string>> {
  const { data, error } = await db().from("rsvps").select("email").eq("event_id", eventId).eq("going", false);
  if (error) console.error("Loading can't-go RSVPs failed:", error.message);
  return new Set((data ?? []).map((r) => (r.email as string).toLowerCase()));
}
