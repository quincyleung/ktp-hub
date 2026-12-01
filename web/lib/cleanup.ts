import "server-only";
import { BUCKET } from "./post-extras";
import { db } from "./supabase";

const DAY_MS = 24 * 60 * 60_000;
/** Guests' own posts are deleted this long after they post them. */
export const GUEST_POST_DAYS = 7;
/** Announcements keep their photos and files this long; the posts themselves stay. */
export const ATTACHMENT_MONTHS = 6;

/**
 * Clears out what nobody needs, so the storage doesn't fill up:
 * 1. Guests' own posts after GUEST_POST_DAYS (their photos and files go too).
 * 2. Photos and files on the chapter's announcements after ATTACHMENT_MONTHS:
 *    they come off the post (its text, poll and links stay).
 * 3. Photos and files that aren't on any post, a day after they were
 *    uploaded: a post never finished, or ones let go in steps 1 and 2.
 * The made-up announcements every guest sees (demo_owner "sample") stay.
 * With dryRun, it only says what it would delete.
 */
export async function cleanUp(
  now = new Date(),
  dryRun = false,
): Promise<{ guestPosts: number; oldAttachments: number; files: number }> {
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

  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - ATTACHMENT_MONTHS);
  const { data: aged, error: agedError } = await db()
    .from("post_attachments")
    .select("id, posts!inner(audience)")
    .neq("posts.audience", "demo")
    .lt("created_at", cutoff.toISOString())
    .limit(500);
  if (agedError) throw new Error(`Finding old photos and files failed: ${agedError.message}`);
  const agedIds = (aged ?? []).map((a) => a.id as string);
  if (agedIds.length && !dryRun) {
    const { error } = await db().from("post_attachments").delete().in("id", agedIds);
    if (error) throw new Error(`Taking old photos and files off posts failed: ${error.message}`);
  }

  const dayAgo = new Date(now.getTime() - DAY_MS).toISOString();
  const { data: stale, error: staleError } = await db().rpc("stale_uploads", { p_before: dayAgo, p_limit: 200 });
  if (staleError) throw new Error(`Finding unposted uploads failed: ${staleError.message}`);
  const paths = (stale ?? []) as string[];
  if (paths.length && !dryRun) {
    const { error } = await db().storage.from(BUCKET).remove(paths);
    if (error) throw new Error(`Deleting unposted uploads failed: ${error.message}`);
  }
  return { guestPosts: ids.length, oldAttachments: agedIds.length, files: paths.length };
}
