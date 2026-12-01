import "server-only";
import { cookies } from "next/headers";
import type { Profile } from "./people";
import type { BoardEntry, BrotherRow, CheckinSummary } from "./points-data";
import { isCategory, requirement, type Category } from "./points";
import { SAMPLE_INACTIVE, SAMPLE_PROFILES } from "./sample-people";
import { SAMPLE_TOTALS } from "./sample-points";
import { db } from "./supabase";

// Guest mode: anyone signed in who isn't on the roster gets the whole app, the
// board's tools included, on made-up brothers and events. What they do is
// theirs alone: their profile and the points they add are saved for them only.

/** A guest's own profile lives at /people/me. */
export const GUEST_PROFILE_ID = "me";

const PROFILE_COLUMNS =
  "name, pronouns, year, major, minor, hometown, pledge_class, linkedin, phone, instagram, interests, about, image_url";

type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

/** The guest's saved profile row, or null. `failed`: the table couldn't be read. */
export async function getGuestProfileRow(userId: string): Promise<{ row: Row | null; failed: boolean }> {
  const { data, error } = await db().from("guest_profiles").select(PROFILE_COLUMNS).eq("user_id", userId).maybeSingle();
  if (error) console.error("Loading a guest's profile failed:", error.message);
  return { row: (data as Row | null) ?? null, failed: !!error };
}

/** The guest's profile, shaped like a brother's, with the Guest label. */
export function guestProfile(row: Row, email: string): Profile {
  return {
    id: GUEST_PROFILE_ID,
    name: text(row.name) ?? "You",
    email,
    year: text(row.year),
    type: "guest",
    imageUrl: text(row.image_url),
    pronouns: text(row.pronouns),
    major: text(row.major),
    minor: text(row.minor),
    hometown: text(row.hometown),
    pledgeClass: text(row.pledge_class),
    linkedin: text(row.linkedin),
    interests: Array.isArray(row.interests) ? (row.interests as string[]) : [],
    about: text(row.about),
    isLead: false,
    phone: text(row.phone),
    instagram: text(row.instagram),
  };
}

/** Saves the guest's profile fields (a whole profile, or one onboarding step). */
export async function saveGuestProfile(userId: string, values: Record<string, unknown>): Promise<boolean> {
  const { error } = await db()
    .from("guest_profiles")
    .upsert({ user_id: userId, ...values, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) console.error("Saving a guest's profile failed:", error.message);
  return !error;
}

/** Keeps the guest's profile photo in step with their sign-in account. */
export async function syncGuestPhoto(userId: string, imageUrl: string | null): Promise<void> {
  const { error } = await db().from("guest_profiles").update({ image_url: imageUrl }).eq("user_id", userId);
  if (error) console.error("Saving a guest's photo failed:", error.message);
}

// ---------------------------------------------------------------------------
// Brothers' points, on the made-up brothers

const BROTHERS = SAMPLE_PROFILES.filter((p) => p.type !== "alumni");
/** The made-up brothers who've paid dues (their totals include it). */
const PAID = new Set(["sample-1", "sample-2", "sample-3", "sample-4", "sample-5", "sample-9", "sample-10", "sample-11", "sample-12", "sample-13", "sample-16"]);

export const isGuestBrother = (id: unknown): id is string => typeof id === "string" && BROTHERS.some((b) => b.id === id);

async function guestPoints(userId: string) {
  const { data, error } = await db()
    .from("guest_points")
    .select("id, brother, category, points, note, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) console.error("Loading a guest's points failed:", error.message);
  return { rows: (data ?? []) as Row[], failed: !!error };
}

/** Brothers' points for a guest: the made-up brothers, plus what this guest added. */
export async function getGuestBrothers(userId: string): Promise<{ people: BrotherRow[]; entries: BoardEntry[]; failed: boolean }> {
  const { rows, failed } = await guestPoints(userId);
  const people = BROTHERS.map((b) => {
    const mine = rows.filter((r) => r.brother === b.id);
    return {
      id: b.id,
      name: b.name,
      imageUrl: b.imageUrl,
      total: (SAMPLE_TOTALS[b.id] ?? 0) + mine.reduce((sum, r) => sum + (r.points as number), 0),
      paid: PAID.has(b.id) || mine.some((r) => r.category === "dues"),
      inactive: SAMPLE_INACTIVE.has(b.id),
      pledge: b.type === "pledge",
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const entries: BoardEntry[] = rows.map((r) => ({
    id: r.id as string,
    category: r.category as Category,
    points: r.points as number,
    note: r.note as string,
    at: r.created_at as string,
    name: BROTHERS.find((b) => b.id === r.brother)?.name ?? "",
    memberId: r.brother as string,
  }));
  return { people, entries, failed };
}

/** Adds points (or dues) to made-up brothers for a guest. Dues skip who's already paid. */
export async function addGuestPoints(
  userId: string,
  ids: string[],
  category: Category,
  points: number,
  note: string,
): Promise<{ added: number; skipped: number } | null> {
  let todo = ids;
  if (category === "dues") {
    const { people } = await getGuestBrothers(userId);
    const paid = new Set(people.filter((p) => p.paid).map((p) => p.id));
    todo = ids.filter((id) => !paid.has(id));
    if (todo.length === 0) return { added: 0, skipped: ids.length };
  }
  const amount = category === "dues" ? requirement("dues").max : points;
  const { error } = await db()
    .from("guest_points")
    .insert(todo.map((brother) => ({ user_id: userId, brother, category, points: amount, note })));
  if (error) {
    console.error("Adding a guest's points failed:", error.message);
    return null;
  }
  return { added: todo.length, skipped: ids.length - todo.length };
}

/** Removes one of the guest's own entries. */
export async function removeGuestPoints(userId: string, id: string): Promise<boolean> {
  const { error } = await db().from("guest_points").delete().eq("id", id).eq("user_id", userId);
  if (error) console.error("Removing a guest's points failed:", error.message);
  return !error;
}

// ---------------------------------------------------------------------------
// Running a check-in: the guest's is kept on their phone (a cookie), not saved

export type GuestCheckin = { title: string; category: Category; points: number; endsAt: string };
const CHECKIN_COOKIE = "ktp_guest_checkin";

/** The check-in this guest started, if it's still open. */
export async function getGuestCheckin(now = Date.now()): Promise<GuestCheckin | null> {
  const raw = (await cookies()).get(CHECKIN_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<GuestCheckin>;
    const ok =
      typeof v.title === "string" &&
      isCategory(v.category) &&
      typeof v.points === "number" &&
      typeof v.endsAt === "string" &&
      Date.parse(v.endsAt) > now;
    return ok ? (v as GuestCheckin) : null;
  } catch {
    return null;
  }
}

export async function setGuestCheckin(run: GuestCheckin): Promise<void> {
  (await cookies()).set(CHECKIN_COOKIE, JSON.stringify(run), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(run.endsAt),
  });
}

/** The guest's check-in, for Check-ins this quarter and Open now (theirs is the only one). */
export async function guestCheckins(now: Date): Promise<CheckinSummary[]> {
  const run = await getGuestCheckin(now.getTime());
  if (!run) return [];
  return [
    {
      id: "sample",
      title: run.title,
      category: run.category,
      points: run.points,
      startsAt: new Date(now.getTime() - 60_000).toISOString(),
      endsAt: run.endsAt,
      count: 5, // the made-up brothers on its screen
      createdBy: null,
    },
  ];
}
