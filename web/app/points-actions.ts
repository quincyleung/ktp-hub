"use server";

import { refresh } from "next/cache";
import QRCode from "qrcode";
import { checkinUrl, isOpen, recordMiss, TOO_MANY_MISSES, tooManyMisses } from "@/lib/checkin";
import { getGoogleEvents } from "@/lib/gcal";
import {
  addGuestPoints,
  getGuestCheckin,
  getGuestProfileRow,
  isGuestBrother,
  removeGuestPoints,
  setGuestCheckin,
} from "@/lib/guest";
import { isCategory, requirement, type Category } from "@/lib/points";
import { CHECKIN_DAYS_AHEAD, getTotal, ledMeetings } from "@/lib/points-data";
import { notifyChapter, UUID } from "@/lib/posts";
import { quarterOf } from "@/lib/quarters";
import { sampleEvents } from "@/lib/sample-events";
import { sampleAttendees, sampleStandings, SAMPLE_EVENT } from "@/lib/sample-points";
import { parseScan, SAMPLE_CODE } from "@/lib/scan";
import { db } from "@/lib/supabase";
import { clockTime, timeOrDate } from "@/lib/time";
import { memberType } from "@/lib/roles";
import { canRunCheckins, getViewer, type Viewer } from "@/lib/viewer";

type Fail = { ok: false; error: string };
const DAY_MS = 24 * 60 * 60 * 1000;
/** A check-in set up ahead opens this long before its event starts. */
const OPEN_EARLY = 30 * 60 * 1000;
const fail = (error: string): Fail => ({ ok: false, error });

export type CheckInResult =
  | { ok: true; already: boolean; title: string; category: Category; points: number; total: number | null }
  | Fail;

type CheckinRow = {
  id: string;
  code: string;
  title: string;
  category: Category;
  points: number;
  quarter: string;
  starts_at: string;
  ends_at: string;
  created_by: string | null;
};

const CHECKIN_COLUMNS = "id, code, title, category, points, quarter, starts_at, ends_at, created_by";

// ---------------------------------------------------------------------------
// Checking in (everyone)

/** A brother scanned a check-in QR code or typed its 6 letters. */
export async function checkIn(scanned: string): Promise<CheckInResult> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first.");
  const code = parseScan(String(scanned ?? ""));
  if (!code) return fail("That isn't a KTP check-in code. Codes are 6 letters.");
  if (await tooManyMisses(viewer.userId)) return fail(TOO_MANY_MISSES);

  // Guests' check-ins all have one code, and only guests can use it.
  const miss = async () => {
    await recordMiss(viewer.userId);
    return fail("That code doesn't match any check-in. Check the 6 letters.");
  };
  if (viewer.role === "guest") return code === SAMPLE_CODE ? guestCheckIn(viewer) : miss();
  if (!viewer.memberId) return fail("Only chapter members can check in.");
  if (code === SAMPLE_CODE) return miss();

  const { data, error } = await db().from("checkins").select(CHECKIN_COLUMNS).eq("code", code).maybeSingle();
  if (error) {
    console.error("checkIn lookup failed:", error.message);
    return fail("The check-in couldn't be saved. Try again.");
  }
  const checkin = data as CheckinRow | null;
  if (!checkin) return miss();
  if (Date.now() < Date.parse(checkin.starts_at)) {
    return fail(`Check-in for ${checkin.title} opens at ${timeOrDate(new Date(checkin.starts_at), new Date())}.`);
  }
  if (!isOpen(checkin)) {
    return fail(`Check-in for ${checkin.title} closed at ${clockTime(new Date(checkin.ends_at))}.`);
  }

  const { error: insertError } = await db().from("points").insert({
    member_id: viewer.memberId,
    quarter: checkin.quarter,
    category: checkin.category,
    points: checkin.points,
    note: checkin.title,
    checkin_id: checkin.id,
  });
  const already = insertError?.code === "23505"; // they checked in to this one before
  if (insertError && !already) {
    console.error("checkIn insert failed:", insertError.message);
    return fail("The check-in couldn't be saved. Try again.");
  }
  if (!already) refresh();
  return {
    ok: true,
    already,
    title: checkin.title,
    category: checkin.category,
    points: checkin.points,
    total: viewer.type === "pledge" ? null : await getTotal(viewer.memberId, checkin.quarter), // pledges only pay dues
  };
}

async function guestCheckIn(viewer: Viewer): Promise<CheckInResult> {
  const { error } = await db().from("guest_checkins").insert({ user_id: viewer.userId });
  const already = error?.code === "23505";
  if (error && !already) {
    console.error("guestCheckIn failed:", error.message);
    return fail("The check-in couldn't be saved. Try again.");
  }
  if (!already) refresh();
  // The check-in they started on this phone, or else the chapter meeting.
  const event = (await getGuestCheckin()) ?? SAMPLE_EVENT;
  return {
    ok: true,
    already,
    title: event.title,
    category: event.category,
    points: event.points,
    total: sampleStandings(true, null, { event }).mine!.total,
  };
}

// ---------------------------------------------------------------------------
// Running a check-in (board and committee leads)

export type StartInput = {
  eventKey: string; // an event on the chapter's Google Calendar, today or ahead
  category: string;
  points: number;
};

export async function startCheckin(input: StartInput): Promise<{ ok: true; id: string } | Fail> {
  const viewer = await getViewer();
  const guest = viewer?.role === "guest"; // runs one like the board, kept on their phone
  if (!viewer || (!guest && (!canRunCheckins(viewer) || !viewer.memberId))) {
    return fail("Only the board and committee leads can run check-ins.");
  }
  const category = viewer.role === "lead" ? "committee" : input?.category;
  if (!isCategory(category) || category === "dues") return fail("Pick what kind of event this is.");
  // Leads: at most what Committee counts for (the board can go up to 30).
  const most = viewer.role === "lead" ? requirement("committee").max : 30;
  const points = Number(input?.points);
  if (!Number.isInteger(points) || points < 1 || points > most) return fail(`Points should be a whole number from 1 to ${most}.`);

  // Only for events on the chapter calendar. One can be set up ahead: it opens
  // OPEN_EARLY before the event starts (or right away, if that's already
  // passed) and closes when the event ends.
  const now = Date.now();
  if (typeof input?.eventKey !== "string" || !input.eventKey) return fail("Pick an event on the calendar.");
  const event = (await (guest ? sampleEvents() : getGoogleEvents())).find((e) => e.key === input.eventKey);
  if (!event || !event.end || event.allDay) return fail("That event isn't on the calendar anymore.");
  if (viewer.role === "lead" && (await ledMeetings([event], viewer)).length === 0) {
    return fail("Committee leads can run check-ins only for their committee's meetings.");
  }
  const endsAt = Date.parse(event.end);
  if (endsAt <= now) return fail(`${event.title} is already over.`);
  if (Date.parse(event.start) > now + CHECKIN_DAYS_AHEAD * DAY_MS) return fail("That event is too far off.");
  const startsAt = Math.max(now, Date.parse(event.start) - OPEN_EARLY);
  const title = event.title.slice(0, 120);
  const eventKey = event.key;

  if (guest) {
    await setGuestCheckin({ title, category, points, endsAt: new Date(endsAt).toISOString() });
    return { ok: true, id: "sample" };
  }

  // One check-in per event (the database makes sure, even if two people start
  // it at once). If this event's is already set up (say, another board member
  // started it), show that one. If it was ended early, it opens again, with the
  // same code, until the event ends.
  const existing = async () => {
    const { data } = await db()
      .from("checkins")
      .select("id, ends_at")
      .eq("event_key", eventKey)
      .order("ends_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data as { id: string; ends_at: string } | null;
  };
  const found = await existing();
  if (found) {
    if (Date.parse(found.ends_at) <= now) {
      const { error } = await db().from("checkins").update({ ends_at: new Date(endsAt).toISOString() }).eq("id", found.id);
      if (error) {
        console.error("Reopening a check-in failed:", error.message);
        return fail("The check-in couldn't be started. Try again.");
      }
      refresh();
    }
    return { ok: true, id: found.id };
  }

  // The database picks the code. Two check-ins getting the same one is very
  // unlikely; if it happens, try once more. (A clash can also mean someone else
  // just started this event's check-in: then it's that one.)
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await db()
      .from("checkins")
      .insert({
        title,
        category,
        points,
        quarter: quarterOf(new Date(startsAt)),
        event_key: eventKey,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
        created_by: viewer.memberId,
      })
      .select("id")
      .single();
    if (data) {
      refresh();
      return { ok: true, id: data.id as string };
    }
    if (error?.code !== "23505") {
      console.error("startCheckin failed:", error?.message);
      break;
    }
    const theirs = await existing();
    if (theirs) return { ok: true, id: theirs.id };
  }
  return fail("The check-in couldn't be started. Try again.");
}

async function loadCheckin(id: string): Promise<CheckinRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await db().from("checkins").select(CHECKIN_COLUMNS).eq("id", id).maybeSingle();
  if (error) console.error("Loading a check-in failed:", error.message);
  return (data as CheckinRow | null) ?? null;
}

const mayShow = (viewer: Viewer, c: CheckinRow) =>
  viewer.role === "board" || (viewer.role === "lead" && c.created_by === viewer.memberId);

export type Attendee = { id: string; name: string; imageUrl: string | null; at: string };

export type CheckinStatus =
  | {
      ok: true;
      open: boolean;
      startsAt: string; // set up ahead: it opens then
      endsAt: string;
      code: string | null; // the 6 letters, until it closes (shown ahead, so it can be shared)
      qr: string | null; // the QR code as a PNG data URL, until it closes
      attendees: Attendee[];
    }
  | Fail;

async function qrImage(text: string) {
  // Black on white, whatever the theme, so every camera can read it. A PNG
  // rather than an SVG so it can be copied or saved (touch and hold, or
  // right-click) and pasted onto a slide; its white margin goes with it.
  return QRCode.toDataURL(text, {
    type: "image/png",
    margin: 2,
    scale: 24,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}

/** The check-in screen: the code, and who's checked in so far. `withQr`: also send the QR code. */
export async function checkinStatus(id: string, withQr = true): Promise<CheckinStatus> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first.");
  const now = Date.now();

  if (id === "sample") {
    if (viewer.role !== "guest") return fail("That check-in doesn't exist, or it isn't yours to show.");
    const attendees = sampleAttendees(now);
    const [run, { data }, { row }] = await Promise.all([
      getGuestCheckin(now),
      db().from("guest_checkins").select("created_at").eq("user_id", viewer.userId).maybeSingle(),
      getGuestProfileRow(viewer.userId),
    ]);
    if (data) {
      attendees.unshift({
        id: "you",
        name: viewer.name || "You",
        imageUrl: (row?.image_url as string | null) ?? null,
        at: data.created_at as string,
      });
    }
    return {
      ok: true,
      open: !!run,
      startsAt: new Date(now - 20 * 60_000).toISOString(),
      endsAt: run?.endsAt ?? new Date(now).toISOString(),
      code: SAMPLE_CODE,
      qr: withQr ? await qrImage(checkinUrl(SAMPLE_CODE)) : null,
      attendees,
    };
  }

  const c = await loadCheckin(id);
  if (!c || !mayShow(viewer, c)) return fail("That check-in doesn't exist, or it isn't yours to show.");
  const open = isOpen(c, now);
  const showCode = now < Date.parse(c.ends_at); // open, or not open yet

  const { data, error } = await db()
    .from("points")
    .select("id, created_at, members!points_member_id_fkey(name, image_url)")
    .eq("checkin_id", c.id)
    .order("created_at", { ascending: false });
  if (error) console.error("Loading attendees failed:", error.message);
  const attendees = (data ?? []).map((r) => {
    const m = r.members as unknown as { name: string; image_url: string | null } | null;
    return { id: r.id as string, name: m?.name ?? "Someone", imageUrl: m?.image_url ?? null, at: r.created_at as string };
  });

  return {
    ok: true,
    open,
    startsAt: c.starts_at,
    endsAt: c.ends_at,
    code: showCode ? c.code : null,
    qr: showCode && withQr ? await qrImage(checkinUrl(c.code)) : null,
    attendees,
  };
}

/** Closes a check-in early. The code stops working right away. */
export async function endCheckin(id: string): Promise<{ ok: true } | Fail> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first.");
  const c = await loadCheckin(id);
  if (!c || !mayShow(viewer, c)) return fail("Only the board or whoever started it can end this check-in.");
  const end = Math.max(Date.now(), Date.parse(c.starts_at) + 1000);
  const { error } = await db()
    .from("checkins")
    .update({ ends_at: new Date(Math.min(end, Date.parse(c.ends_at))).toISOString() })
    .eq("id", c.id);
  if (error) {
    console.error("endCheckin failed:", error.message);
    return fail("The check-in couldn't be ended. Try again.");
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Managing points (board)

// Guests get the board's tools on the made-up brothers (lib/guest).
const guestViewer = async () => {
  const viewer = await getViewer();
  return viewer?.role === "guest" ? viewer : null;
};

const boardOnly = async () => {
  const viewer = await getViewer();
  return viewer && viewer.role === "board" && viewer.memberId ? viewer : null;
};

/**
 * Board: deletes a whole check-in (say, a test) and every point it gave.
 * To take back one person's check-in, remove them from its list instead.
 */
export async function deleteCheckin(id: string): Promise<{ ok: true } | Fail> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can delete a check-in.");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That check-in doesn't exist.");
  const { error } = await db().from("checkins").delete().eq("id", id); // its points go with it
  if (error) {
    console.error("deleteCheckin failed:", error.message);
    return fail("The check-in couldn't be deleted. Try again.");
  }
  refresh();
  return { ok: true };
}

/** Removes one entry: someone's check-in, or points the board added. */
export async function removePoints(pointId: string): Promise<{ ok: true } | Fail> {
  const guest = await guestViewer();
  const viewer = guest ?? (await boardOnly());
  if (!viewer) return fail("Only the board can remove points.");
  if (typeof pointId !== "string" || !UUID.test(pointId)) return fail("That entry doesn't exist.");
  if (guest) {
    if (!(await removeGuestPoints(guest.userId, pointId))) return fail("That couldn't be removed. Try again.");
    refresh();
    return { ok: true };
  }
  const { error } = await db().from("points").delete().eq("id", pointId);
  if (error) {
    console.error("removePoints failed:", error.message);
    return fail("That couldn't be removed. Try again.");
  }
  refresh();
  return { ok: true };
}

/** Board: marks a brother inactive (or active again) this quarter. */
export async function setInactive(memberId: string, inactive: boolean): Promise<{ ok: true } | Fail> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can change this.");
  if (typeof memberId !== "string" || !UUID.test(memberId) || typeof inactive !== "boolean") {
    return fail("That didn't look right.");
  }
  // Pledges only pay dues, so there's nothing to be inactive from.
  const { data: member } = await db().from("members").select("role, status").eq("id", memberId).maybeSingle();
  if (!member) return fail("That brother isn't on the roster.");
  if (memberType(member.role as string, member.status as string | null) === "pledge") {
    return fail("Pledges can't be marked inactive.");
  }
  const quarter = quarterOf(new Date());
  const { error } = inactive
    ? await db()
        .from("inactive_members")
        .upsert({ member_id: memberId, quarter, created_by: viewer.memberId }, { onConflict: "member_id,quarter", ignoreDuplicates: true })
    : await db().from("inactive_members").delete().eq("member_id", memberId).eq("quarter", quarter);
  if (error) {
    console.error("setInactive failed:", error.message);
    return fail("That didn't save. Try again.");
  }
  refresh();
  return { ok: true };
}

/** Tells each brother who just got points, on their phones. It doesn't stop the points if it fails. */
async function notifyPoints(memberIds: string[], category: Category, points: number, note: string) {
  try {
    const { data, error } = await db().from("members").select("email_lower").in("id", memberIds);
    if (error) throw new Error(error.message);
    const emails = new Set((data ?? []).map((m) => m.email_lower as string).filter(Boolean));
    const label = requirement(category).label;
    const amount = `${points > 0 ? "+" : "−"}${Math.abs(points)} ${Math.abs(points) === 1 ? "point" : "points"}`;
    const title =
      category === "dues" ? "Dues marked paid" : points > 0 ? `${amount} for ${label}` : `${amount} from ${label}`;
    const body = category === "dues" ? `${amount} for Dues. Thanks!` : note;
    await notifyChapter({ title, body, url: "/points?tab=yours" }, "announcement", new Set(), emails);
  } catch (err) {
    console.error("Point notification failed:", err);
  }
}

/**
 * Board: the same points for one or more brothers, like everyone at a
 * fundraiser, or dues (always the full 20, once a quarter: anyone who
 * already paid is skipped and counted in `skipped`).
 */
export async function addPoints(input: {
  memberIds: string[];
  category: string;
  points: number;
  note: string;
}): Promise<{ ok: true; added: number; skipped: number } | Fail> {
  const guest = await guestViewer();
  const viewer = guest ?? (await boardOnly());
  if (!viewer) return fail("Only the board can add points.");
  const ids = Array.isArray(input?.memberIds) ? [...new Set(input.memberIds)] : [];
  if (ids.length === 0) return fail("Pick at least one brother.");
  const known = guest ? isGuestBrother : (id: unknown) => typeof id === "string" && UUID.test(id);
  if (ids.length > 300 || !ids.every(known)) return fail("Pick brothers from the list.");
  const category = input?.category;
  if (!isCategory(category)) return fail("Pick a requirement.");
  const points = category === "dues" ? requirement("dues").max : Number(input?.points);
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 30) {
    return fail("Points should be a whole number from -30 to 30 (not 0).");
  }
  const note = String(input?.note ?? "").trim();
  if (!note) return fail("Add what it's for, like the event's name.");
  if (note.length > 120) return fail("Keep the note under 120 characters.");

  if (guest) {
    const r = await addGuestPoints(guest.userId, ids, category, points, note);
    if (!r) return fail("The points couldn't be saved. Try again.");
    refresh();
    return { ok: true, ...r };
  }

  const quarter = quarterOf(new Date());
  let todo = ids;
  if (category === "dues") {
    // Dues are paid once a quarter (a unique index), so skip who's already paid.
    const { data, error } = await db()
      .from("points")
      .select("member_id")
      .eq("quarter", quarter)
      .eq("category", "dues")
      .in("member_id", ids);
    if (error) {
      console.error("addPoints dues check failed:", error.message);
      return fail("The points couldn't be saved. Try again.");
    }
    const paid = new Set((data ?? []).map((r) => r.member_id as string));
    todo = ids.filter((id) => !paid.has(id));
    if (todo.length === 0) return { ok: true, added: 0, skipped: ids.length };
  }
  // All or nothing: one insert, so nobody gets points if any row fails.
  const { error } = await db()
    .from("points")
    .insert(todo.map((id) => ({ member_id: id, quarter, category, points, note, created_by: viewer.memberId })));
  if (error?.code === "23505") return fail("Someone else just marked one of them paid. Try again.");
  if (error) {
    console.error("addPoints failed:", error.message);
    return fail("The points couldn't be saved. Try again.");
  }
  await notifyPoints(todo, category, points, note);
  refresh();
  return { ok: true, added: todo.length, skipped: ids.length - todo.length };
}
