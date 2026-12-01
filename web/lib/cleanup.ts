import "server-only";
import { BUCKET } from "./post-extras";
import { db } from "./supabase";

const DAY_MS = 24 * 60 * 60_000;
/** Guests' own posts are deleted this long after they post them. */
export const GUEST_POST_DAYS = 7;

/**
 * Clears out what nobody needs, so the storage doesn't fill up:
 * 1. Guests' own posts after GUEST_POST_DAYS (their photos and files go too).
 * 2. Photos and files that aren't on any post, a day after they were
 *    uploaded: a post never finished, or one just deleted in step 1.
 * The made-up announcements every guest sees (demo_owner "sample") stay.
 * With dryRun, it only says what it would delete.
 */
export async function cleanUp(now = new Date(), dryRun = false): Promise<{ guestPosts: number; files: number }> {
  const weekAgo = new Date(now.getTime() - GUEST_POST_DAYS * DAY_MS).toISOString();
  const { data: old, error: oldError } = await db()
    .from("posts")
    .select("id")
    .eq("audience", "demo")
    .neq("demo_owner", "sample")
    .lt("created_at", weekAgo)
    .limit(200);
  if (oldError) throw new Error(`Finding old guest posts failed: ${oldError.message}`);
  const ids = (old ?? []).map((p) => p.id as string);
  if (ids.length && !dryRun) {
    const { error } = await db().from("posts").delete().in("id", ids);
    if (error) throw new Error(`Deleting old guest posts failed: ${error.message}`);
  }

  const dayAgo = new Date(now.getTime() - DAY_MS).toISOString();
  const { data: stale, error: staleError } = await db().rpc("stale_uploads", { p_before: dayAgo, p_limit: 200 });
  if (staleError) throw new Error(`Finding unposted uploads failed: ${staleError.message}`);
  const paths = (stale ?? []) as string[];
  if (paths.length && !dryRun) {
    const { error } = await db().storage.from(BUCKET).remove(paths);
    if (error) throw new Error(`Deleting unposted uploads failed: ${error.message}`);
  }
  return { guestPosts: ids.length, files: paths.length };
}
