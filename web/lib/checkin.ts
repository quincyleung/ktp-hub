import "server-only";
import { APP_URL } from "./chapter";
import { db } from "./supabase";

// Each check-in has one code: 6 letters (the database picks them, consonants
// only, so a code never spells a word). The board shows it as a QR code and
// as letters; it works from when the check-in starts until it ends.

/** What the QR code holds. A phone's camera app opens it too. */
export const checkinUrl = (code: string) => `${APP_URL}/c/${code}`;

export const isOpen = (c: { starts_at: string; ends_at: string }, now = Date.now()) =>
  Date.parse(c.starts_at) <= now && now < Date.parse(c.ends_at);

/** Set up ahead and not open yet. */
export const notOpenYet = (c: { starts_at: string }, now = Date.now()) => now < Date.parse(c.starts_at);

// Wrong codes: at most MISS_LIMIT in MISS_WINDOW per person, so nobody can
// try codes until one works (that would be points for an event they weren't at).
const MISS_LIMIT = 5;
const MISS_WINDOW_MS = 5 * 60_000;
export const TOO_MANY_MISSES = "Too many wrong codes. Wait a few minutes, then try again.";

/** True once someone has typed MISS_LIMIT wrong codes in the last MISS_WINDOW. */
export async function tooManyMisses(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - MISS_WINDOW_MS).toISOString();
  const { count, error } = await db()
    .from("checkin_misses")
    .select("user_id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("at", since);
  // If it can't be checked (say, before the migration runs), don't lock everyone out.
  if (error) console.error("Checking wrong codes failed:", error.message);
  return (count ?? 0) >= MISS_LIMIT;
}

/** Notes one wrong code, and clears that person's old ones. */
export async function recordMiss(userId: string): Promise<void> {
  const { error } = await db().from("checkin_misses").insert({ user_id: userId });
  if (error) console.error("Saving a wrong code failed:", error.message);
  const old = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
  await db().from("checkin_misses").delete().eq("user_id", userId).lt("at", old);
}
