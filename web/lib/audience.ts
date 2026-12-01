import "server-only";
import { cache } from "react";
import { quarterOf } from "./quarters";
import { db } from "./supabase";
import type { Viewer } from "./viewer";

// Who an announcement is for. The whole chapter, the board, committee leads,
// or one committee: only that group sees it and gets the notification, and the
// board sees everything. Whoever posted it always sees it too. Guests see only
// "demo" posts: the made-up ones (demo_owner "sample") and their own, which only
// they see, whoever they picked.

export type Audience = "chapter" | "board" | "leads" | "committee";

/** What a group is called on cards and in the post form. */
export const AUDIENCE_LABEL: Record<Exclude<Audience, "committee">, string> = {
  chapter: "Everyone",
  board: "Board only",
  leads: "Committee leads",
};

/** What the person looking can see and send. */
export type Scope = {
  board: boolean;
  lead: boolean; // a committee lead (by role, or because they lead a committee)
  committees: string[]; // committees they're on
  leads: string[]; // committees they lead
  email: string;
  owner: string | null; // a guest: their own posts, which only they see
};

/** The committees someone is on and leads, loaded once per request. */
export const getScope = (viewer: Viewer) => scopeFor(viewer.userId, viewer.memberId, viewer.role, viewer.email);

/** Guests post like the board, to anyone; their posts reach only themselves. */
export const postsAsBoard = (scope: Scope) => scope.board || scope.owner !== null;

// Cached by plain values, since each getViewer() call makes a new object.
const scopeFor = cache(async (userId: string, memberId: string | null, role: Viewer["role"], email: string): Promise<Scope> => {
  const [joined, led] = await Promise.all([
    db().from("committee_members").select("committee_id").eq("user_id", userId),
    memberId
      ? db().from("committee_leads").select("committee_id").eq("member_id", memberId)
      : Promise.resolve({ data: [] as { committee_id: string }[], error: null }),
  ]);
  if (joined.error) console.error("Loading your committees failed:", joined.error.message);
  if (led.error) console.error("Loading the committees you lead failed:", led.error.message);
  const leads = (led.data ?? []).map((r) => r.committee_id as string);
  return {
    board: role === "board",
    lead: role === "lead" || leads.length > 0,
    committees: (joined.data ?? []).map((r) => r.committee_id as string),
    leads,
    email,
    owner: role === "guest" ? userId : null,
  };
});

// PostgREST wants values with dots or @ in double quotes.
/** demo_owner of the made-up announcements every guest sees (in the guest-mode migration). */
const SAMPLE_POSTS = "sample";

const quoted = (v: string) => `"${v.replace(/["\\]/g, "")}"`;

/**
 * A PostgREST `or` filter for the posts someone can see: everything for the
 * board; otherwise chapter posts, their groups' posts, and their own.
 */
export function visibleFilter(scope: Scope): string {
  if (scope.owner) return `and(audience.eq.demo,demo_owner.in.(${quoted(scope.owner)},${SAMPLE_POSTS}))`;
  if (scope.board) return "audience.in.(chapter,board,leads,committee)";
  const parts = ["audience.eq.chapter", `author_email.eq.${quoted(scope.email)}`];
  if (scope.lead) parts.push("audience.eq.leads");
  const committees = [...new Set([...scope.committees, ...scope.leads])];
  if (committees.length) parts.push(`and(audience.eq.committee,committee_id.in.(${committees.join(",")}))`);
  return parts.join(",");
}

/** Can someone see this post? (The same rule as visibleFilter.) */
export function canSee(
  post: { audience: string; committee_id: string | null; author_email: string | null; demo_owner?: string | null },
  scope: Scope,
): boolean {
  if (scope.owner) {
    return post.audience === "demo" && (post.demo_owner === scope.owner || post.demo_owner === SAMPLE_POSTS);
  }
  if (post.audience === "demo") return false;
  if (scope.board || post.audience === "chapter") return true;
  if (post.author_email && post.author_email.toLowerCase() === scope.email.toLowerCase()) return true;
  if (post.audience === "leads") return scope.lead;
  if (post.audience === "committee" && post.committee_id) {
    return scope.committees.includes(post.committee_id) || scope.leads.includes(post.committee_id);
  }
  return false;
}

export type AudienceOption = { value: string; label: string };

/**
 * Where someone can send an announcement: the board anywhere (and any of this
 * quarter's committees); a lead only to the committees they lead.
 */
export async function audienceOptions(viewer: Viewer, now = new Date()): Promise<AudienceOption[]> {
  const scope = await getScope(viewer);
  const asBoard = postsAsBoard(scope);
  if (!asBoard && scope.leads.length === 0) return [];
  let query = db().from("committees").select("id, name").eq("quarter", quarterOf(now)).order("name");
  if (!asBoard) query = query.in("id", scope.leads);
  const { data, error } = await query;
  if (error) console.error("Loading committees for the post form failed:", error.message);
  const committees = (data ?? []).map((c) => ({ value: `committee:${c.id}`, label: `${c.name} committee` }));
  return asBoard
    ? [
        { value: "chapter", label: AUDIENCE_LABEL.chapter },
        { value: "board", label: AUDIENCE_LABEL.board },
        { value: "leads", label: AUDIENCE_LABEL.leads },
        ...committees,
      ]
    : committees;
}

/** The emails (lowercase) of everyone in a group, for its notification. */
export async function audienceEmails(audience: Audience, committeeId: string | null): Promise<Set<string>> {
  const emails = new Set<string>();
  const add = (rows: { email?: string | null; email_lower?: string | null }[] | null) => {
    for (const r of rows ?? []) {
      const e = (r.email_lower ?? r.email ?? "").toLowerCase();
      if (e) emails.add(e);
    }
  };
  const leadsOf = async (filter?: string) => {
    let q = db().from("committee_leads").select("members!committee_leads_member_id_fkey(email_lower)");
    if (filter) q = q.eq("committee_id", filter);
    const { data, error } = await q;
    if (error) console.error("Loading committee leads failed:", error.message);
    add((data ?? []).map((r) => r.members as unknown as { email_lower: string | null }));
  };

  if (audience === "board" || audience === "leads") {
    const { data, error } = await db().from("members").select("email_lower").eq("role", audience === "board" ? "board" : "lead");
    if (error) console.error("Loading the group failed:", error.message);
    add(data);
    if (audience === "leads") await leadsOf();
  }
  if (audience === "committee" && committeeId) {
    const { data, error } = await db()
      .from("committee_members")
      .select("email, members!committee_members_member_id_fkey(email_lower)")
      .eq("committee_id", committeeId)
      .not("member_id", "is", null); // brothers only: a guest who tapped Join isn't really in it
    if (error) console.error("Loading the committee failed:", error.message);
    add(
      (data ?? []).map((r) => ({
        email: r.email as string | null,
        email_lower: (r.members as unknown as { email_lower: string | null } | null)?.email_lower ?? null,
      })),
    );
    await leadsOf(committeeId);
  }
  return emails;
}
