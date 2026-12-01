import "server-only";
import { connection } from "next/server";
import { AUDIENCE_LABEL, canSee, visibleFilter, type Scope } from "./audience";
import { mergeCalendar, type CalendarItem } from "./calendar-feed";
import { getGoogleEvents } from "./gcal";
import { sampleEvents } from "./sample-events";
import { getAuthors, type Person } from "./people";
import { cantGoEmails } from "./rsvp-data";
import { sendPush, type PushPayload } from "./push";
import { db } from "./supabase";
import { clockTime, dayKey, timeUntil } from "./time";

export type Post = {
  id: string;
  kind: "event" | "announcement";
  title: string;
  body: string | null;
  starts_at: string | null;
  location: string | null;
  created_by: string;
  created_at: string;
  links?: unknown; // labeled links, read with readLinks (lib/post-extras)
  audience: string; // chapter, board, leads, or committee (lib/audience)
  committee_id: string | null;
  author_email: string | null;
  demo_owner?: string | null; // a guest's post: only they see it (lib/audience)
  committee?: { name: string } | null;
};

const COLUMNS =
  "id, kind, title, body, starts_at, location, created_by, created_at, links, audience, committee_id, author_email, demo_owner, committee:committees(name)";

/** Who a post went to, for a tag on its card: null when it's for everyone. */
export function groupLabel(p: Pick<Post, "audience" | "committee">): string | null {
  if (p.audience === "board" || p.audience === "leads") return AUDIENCE_LABEL[p.audience];
  if (p.audience === "committee") return `${p.committee?.name ?? "A"} committee`;
  return null;
}
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** How many days ahead Home's Coming up shows. */
const UPCOMING_DAYS = 7;

// Events count as upcoming until 3 hours after they start.
const EVENT_GRACE_MS = 3 * 60 * 60 * 1000;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Everyone who's signed in sees the chapter's posts, guests included (for now,
// so graders can see the feed). Only roster members get notifications for them.
const chapterPosts = () => db().from("posts").select(COLUMNS).eq("audience", "chapter");

// Posts someone can see: the chapter's, their groups', and their own (the board sees all).
const visiblePosts = (scope: Scope) => db().from("posts").select(COLUMNS).or(visibleFilter(scope));

export function postToItem(p: Post): CalendarItem {
  const start = new Date(p.starts_at!);
  return {
    key: `p:${p.id}`,
    id: `p:${p.id}`,
    source: "app",
    postId: p.id,
    title: p.title,
    start: start.toISOString(),
    end: null,
    day: dayKey(start),
    allDay: false,
    location: p.location,
    details: p.body,
  };
}

/** Home: what's coming up (board posts plus the next 30 days of the Google Calendar) and announcements. */
/**
 * Home. `scope` decides which announcements show (without it, only the
 * chapter's). Guests get made-up events in place of the chapter's.
 */
export async function getHomeFeed(scope?: Scope, guest = !!scope?.owner) {
  await connection();
  const now = new Date();
  const cutoff = now.getTime() - EVENT_GRACE_MS;
  const today = dayKey(now);
  // Coming up: everything from now through the 7th day from today.
  const lastDay = dayKey(new Date(now.getTime() + UPCOMING_DAYS * DAY));

  const [events, announcements, google] = await Promise.all([
    chapterPosts()
      .eq("kind", "event")
      .gte("starts_at", new Date(cutoff).toISOString())
      .order("starts_at", { ascending: true })
      .limit(20),
    (scope ? visiblePosts(scope) : chapterPosts())
      .eq("kind", "announcement")
      .order("created_at", { ascending: false })
      .limit(10),
    guest ? sampleEvents(now) : getGoogleEvents(),
  ]);
  if (events.error) console.error("Loading events failed:", events.error.message);
  if (announcements.error) console.error("Loading announcements failed:", announcements.error.message);

  const googleUpcoming = google.filter((g) => {
    const start = Date.parse(g.start);
    return (g.allDay ? g.day >= today : start >= cutoff) && g.day <= lastDay;
  });
  return {
    now,
    upcoming: mergeCalendar((guest ? [] : ((events.data ?? []) as unknown as Post[])).map(postToItem), googleUpcoming).filter(
      (e) => e.day <= lastDay,
    ),
    announcements: (announcements.data ?? []) as unknown as Post[],
    failed: !!(events.error || announcements.error),
  };
}

/**
 * Calendar: board posts and Google Calendar events from about 4 months back to
 * 8 months ahead. Guests get made-up events instead.
 */
export async function getCalendar(guest = false) {
  await connection();
  const now = new Date();
  const [events, google] = await Promise.all([
    chapterPosts()
      .eq("kind", "event")
      .gte("starts_at", new Date(now.getTime() - 120 * DAY).toISOString())
      .order("starts_at", { ascending: true })
      .limit(300),
    guest ? sampleEvents(now) : getGoogleEvents(),
  ]);
  if (events.error) console.error("Loading calendar events failed:", events.error.message);
  return {
    now,
    items: mergeCalendar((guest ? [] : ((events.data ?? []) as unknown as Post[])).map(postToItem), google),
    failed: !!events.error,
  };
}

/** One post, if the person looking (their `scope`) can see it. */
export async function getPost(id: string, scope: Scope): Promise<Post | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await db().from("posts").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) console.error("Loading a post failed:", error.message);
  const post = (data as unknown as Post | null) ?? null;
  return post && canSee(post, scope) ? post : null;
}

/** Who posted it and its hearts, for the post's own page. */
export async function getPostDetails(
  post: Post,
  userId: string,
): Promise<{ author: Person | null; likes: number; liked: boolean }> {
  const email = (post.author_email ?? "").toLowerCase();
  const [count, mine, authors] = await Promise.all([
    db().from("post_likes").select("post_id", { count: "exact", head: true }).eq("post_id", post.id),
    db().from("post_likes").select("post_id").eq("post_id", post.id).eq("user_id", userId).limit(1),
    getAuthors([email]),
  ]);
  if (count.error) console.error("Loading likes failed:", count.error.message);
  return { author: authors.get(email) ?? null, likes: count.count ?? 0, liked: (mine.data ?? []).length > 0 };
}

export type Update = Post & {
  likes: number;
  liked: boolean;
  author: Person | null; // null if the poster isn't on the roster anymore
};

/** Announcements this old count as read, opened or not. */
const UNREAD_DAYS = 14;

/**
 * Of these posts, the announcements this person hasn't opened (the blue dot):
 * from the last UNREAD_DAYS days, not their own. If reads can't load, none.
 */
export async function getUnread(
  userId: string,
  email: string,
  posts: Pick<Post, "id" | "kind" | "created_at" | "author_email">[],
  now = new Date(),
): Promise<Set<string>> {
  const since = now.getTime() - UNREAD_DAYS * DAY;
  const candidates = posts.filter(
    (p) =>
      p.kind === "announcement" &&
      Date.parse(p.created_at) >= since &&
      (p.author_email ?? "").toLowerCase() !== email.toLowerCase(),
  );
  if (candidates.length === 0) return new Set();
  const { data, error } = await db()
    .from("post_reads")
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", candidates.map((p) => p.id));
  if (error) {
    console.error("Loading what they've read failed:", error.message);
    return new Set();
  }
  const read = new Set((data ?? []).map((r) => r.post_id as string));
  return new Set(candidates.filter((p) => !read.has(p.id)).map((p) => p.id));
}

/** The announcements this person hasn't opened (their blue dots in Notifications), for the bell's dot. */
export async function getUnreadIds(userId: string, email: string, scope: Scope): Promise<string[]> {
  await connection();
  const now = new Date();
  const { data, error } = await db()
    .from("posts")
    .select("id, kind, created_at, author_email")
    .or(visibleFilter(scope))
    .eq("kind", "announcement")
    .gte("created_at", new Date(now.getTime() - UNREAD_DAYS * DAY).toISOString())
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    console.error("Loading unread announcements failed:", error.message);
    return [];
  }
  const posts = (data ?? []) as Pick<Post, "id" | "kind" | "created_at" | "author_email">[];
  return [...(await getUnread(userId, email, posts, now))];
}

/** The notifications feed: every post they can see, newest first, with likes and who posted it. */
export async function getUpdates(userId: string, scope: Scope) {
  await connection();
  const now = new Date();
  const { data, error } = await db()
    .from("posts")
    .select(`${COLUMNS}, post_likes(count)`)
    .or(visibleFilter(scope))
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) console.error("Loading the feed failed:", error.message);
  const rows = (data ?? []) as unknown as (Post & { post_likes: { count: number }[] })[];

  const ids = rows.map((r) => r.id);
  const [mine, authors] = await Promise.all([
    ids.length
      ? db().from("post_likes").select("post_id").eq("user_id", userId).in("post_id", ids)
      : Promise.resolve({ data: [] as { post_id: string }[] }),
    getAuthors(rows.map((r) => (r.author_email ?? "").toLowerCase())),
  ]);
  const liked = new Set((mine.data ?? []).map((l) => l.post_id as string));

  const updates: Update[] = rows.map(({ post_likes, ...post }) => ({
    ...post,
    likes: post_likes?.[0]?.count ?? 0,
    liked: liked.has(post.id),
    author: authors.get((post.author_email ?? "").toLowerCase()) ?? null,
  }));
  return { now, updates, failed: !!error };
}

/** A reminder in the notifications feed, "posted" an hour before an event. */
export type Reminder = { key: string; at: number; event: CalendarItem };

/**
 * Reminders that are out by now: one an hour before each event, until it
 * starts. All-day events don't get them (no start time).
 */
export async function getReminders(guest = false): Promise<{ now: Date; reminders: Reminder[] }> {
  const { now, upcoming } = await getHomeFeed(undefined, guest);
  const t = now.getTime();
  const reminders: Reminder[] = [];
  for (const event of upcoming) {
    const start = Date.parse(event.start);
    if (event.allDay || start <= t || t < start - HOUR) continue;
    reminders.push({ key: `${event.key}:hour`, at: start - HOUR, event });
  }
  return { now, reminders };
}

/**
 * Sends each reminder that's due as a notification, once. A timer in Supabase
 * calls this every 5 minutes (see /api/reminders), so it arrives 55 to 60
 * minutes before the event. Phones with Event reminders off don't get it.
 */
export async function sendDueReminders() {
  const { now, reminders } = await getReminders();
  let sent = 0;
  for (const { event } of reminders) {
    // Claim it first, so it goes out once even if two checks overlap.
    const { data, error } = await db()
      .from("reminders_sent")
      .upsert({ event_key: event.key }, { onConflict: "event_key", ignoreDuplicates: true })
      .select("event_key");
    if (error) throw new Error(error.message);
    if (!data?.length) continue;

    const start = new Date(event.start);
    await notifyChapter(
      {
        title: `${event.title} is happening in ${timeUntil(start, now)}`,
        body: [clockTime(start), event.location].filter(Boolean).join(" · "),
        url: "/notifications",
      },
      "reminders",
      await cantGoEmails(event.id), // they said they can't go, so no reminder
    );
    sent++;
  }
  return sent;
}

/** When the newest post they can see or reminder went out (ms), for the bell's unread dot. */
export async function getLatestPostAt(scope: Scope): Promise<number | null> {
  const [{ data }, { reminders }] = await Promise.all([
    db()
      .from("posts")
      .select("created_at")
      .or(visibleFilter(scope))
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    getReminders(scope.owner !== null),
  ]);
  const times = [...(data ? [Date.parse(data.created_at as string)] : []), ...reminders.map((r) => r.at)];
  return times.length ? Math.max(...times) : null;
}

/** Everyone on the roster, by email (lowercase). */
async function rosterEmails(): Promise<Set<string>> {
  const { data, error } = await db().from("members").select("email_lower");
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((m) => m.email_lower as string | null).filter((e): e is string => !!e));
}

// Supabase filters go in the URL, so long lists of endpoints go in batches.
async function inBatches(items: string[], run: (batch: string[]) => PromiseLike<unknown>) {
  for (let i = 0; i < items.length; i += 20) await run(items.slice(i, i + 20));
}

// Sends one notification to every chapter member's device with notifications
// on ("reminders": only those with Event reminders on). Only people on the
// roster get the chapter's notifications: never guests, and not anyone taken
// off the roster.
// `skip`: emails (lowercase) that don't get this one, like people who can't go to the event.
// `only`: when set, just these emails (lowercase), like one committee.
// `toUser`: instead, just this person's own devices. `guests`: every guest's
// devices instead of the chapter's, never a brother's.
export async function notifyChapter(
  payload: PushPayload,
  kind: "announcement" | "reminders" = "announcement",
  skip: Set<string> = new Set(),
  only?: Set<string>,
  toUser?: string,
  guests = false,
) {
  let query = db().from("push_subscriptions").select("endpoint, email, p256dh, auth");
  if (kind === "reminders") query = query.eq("reminders", true);
  if (toUser) query = query.eq("user_id", toUser);
  const [{ data, error }, roster] = await Promise.all([query, toUser ? null : rosterEmails()]);
  if (error) throw new Error(error.message);
  const subs = ((data ?? []) as { endpoint: string; email: string; p256dh: string; auth: string }[]).filter((s) => {
    if (toUser) return true;
    const email = (s.email ?? "").toLowerCase();
    if (guests) return !roster!.has(email);
    return roster!.has(email) && !skip.has(email) && (!only || only.has(email));
  });

  const results = await Promise.all(
    subs.map(async (s) => ({
      ...s,
      result: await sendPush({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload),
    })),
  );
  const sent = results.filter((r) => r.result.ok);
  const gone = results.filter((r) => !r.result.ok && r.result.gone).map((r) => r.endpoint);
  const failed = results.length - sent.length - gone.length;

  await inBatches(gone, (batch) => db().from("push_subscriptions").delete().in("endpoint", batch));
  const sentAt = new Date().toISOString();
  await inBatches(
    sent.map((r) => r.endpoint),
    (batch) => db().from("push_subscriptions").update({ last_sent_at: sentAt }).in("endpoint", batch),
  );

  return { people: new Set(sent.map((r) => r.email)).size, failed };
}
