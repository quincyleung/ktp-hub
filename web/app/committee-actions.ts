"use server";

import { refresh } from "next/cache";
import { getGoogleEvents } from "@/lib/gcal";
import { UUID } from "@/lib/posts";
import { quarterOf } from "@/lib/quarters";
import { meetingMatch, splitNames } from "@/lib/rsvp";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";

// Committees come from this quarter's calendar (see addCalendarCommittees),
// and the board can add more or edit them; anyone signed in joins or leaves.

type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

function cleanNames(name: unknown, otherNames: unknown): { name: string; aliases: string[] } | string {
  const clean = String(name ?? "").trim().replace(/\s+/g, " ");
  if (!clean) return "Add the committee's name.";
  if (clean.length > 60) return "Keep the name under 60 characters.";
  const aliases = splitNames(String(otherNames ?? "")).filter((a) => a.toLowerCase() !== clean.toLowerCase());
  if (aliases.length > 10) return "Up to 10 other names.";
  if (aliases.some((a) => a.length > 60)) return "Keep each other name under 60 characters.";
  return { name: clean, aliases };
}

const validLeads = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.length <= 10 && ids.every((id) => typeof id === "string" && UUID.test(id));

/** Makes them leads of the committee. They also get the committee lead role, so they can run check-ins. */
async function addLeads(committeeId: string, memberIds: string[]): Promise<boolean> {
  if (memberIds.length === 0) return true;
  const { error } = await db()
    .from("committee_leads")
    .upsert(
      memberIds.map((member_id) => ({ committee_id: committeeId, member_id })),
      { onConflict: "committee_id,member_id", ignoreDuplicates: true },
    );
  if (error) {
    console.error("Adding committee leads failed:", error.message);
    return false;
  }
  const { error: roleError } = await db().from("members").update({ role: "lead" }).in("id", memberIds).eq("role", "member");
  if (roleError) console.error("Making them committee leads failed:", roleError.message);
  return true;
}

async function boardOnly() {
  const viewer = await getViewer();
  return viewer?.role === "board" ? viewer : null;
}

/** Board: adds a committee for this quarter, with its leads (if picked). */
export async function addCommittee(name: string, leadIds: string[] = []): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can add committees.");
  const names = cleanNames(name, "");
  if (typeof names === "string") return fail(names);
  if (!validLeads(leadIds)) return fail("That didn't look right.");
  const { data, error } = await db()
    .from("committees")
    .insert({ quarter: quarterOf(new Date()), ...names, created_by: viewer.memberId })
    .select("id")
    .single();
  if (error?.code === "23505") return fail(`There's already a committee called ${names.name}.`);
  if (error || !data) {
    console.error("addCommittee failed:", error?.message);
    return fail("The committee couldn't be added. Try again.");
  }
  await addLeads(data.id as string, leadIds);
  refresh();
  return { ok: true };
}

/** Board: changes a committee's name, leads and other names (Edit's Save). */
export async function updateCommittee(id: string, name: string, otherNames: string, leadIds: string[]): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can change committees.");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That committee doesn't exist.");
  if (!validLeads(leadIds)) return fail("That didn't look right.");
  const names = cleanNames(name, otherNames);
  if (typeof names === "string") return fail(names);
  // Renamed: keep the old name if this quarter's calendar still uses it, so
  // those meetings stay with this committee instead of coming back as a new one.
  const { data: old } = await db().from("committees").select("name").eq("id", id).maybeSingle();
  const was = old?.name as string | undefined;
  const same = (n: string) => n.toLowerCase() === was?.toLowerCase();
  if (was && !same(names.name) && !names.aliases.some(same) && names.aliases.length < 10) {
    const quarter = quarterOf(new Date());
    const stillUsed = (await getGoogleEvents()).some(
      (e) =>
        quarterOf(new Date(e.start)) === quarter &&
        meetingMatch(e.title, [was]) > 0 &&
        meetingMatch(e.title, [names.name, ...names.aliases]) === 0,
    );
    if (stillUsed) names.aliases.push(was);
  }
  const { error } = await db().from("committees").update(names).eq("id", id);
  if (error?.code === "23505") return fail(`There's already a committee called ${names.name}.`);
  if (error) {
    console.error("updateCommittee failed:", error.message);
    return fail("The changes didn't save. Try again.");
  }
  // Leads: take off the ones removed, add the new ones.
  const { data: current, error: readError } = await db().from("committee_leads").select("member_id").eq("committee_id", id);
  if (readError) {
    console.error("Reading the committee's leads failed:", readError.message);
    return fail("The leads didn't save. Try again.");
  }
  const had = new Set((current ?? []).map((r) => r.member_id as string));
  const gone = [...had].filter((m) => !leadIds.includes(m));
  if (gone.length > 0) {
    const { error: e } = await db().from("committee_leads").delete().eq("committee_id", id).in("member_id", gone);
    if (e) {
      console.error("Removing the committee's leads failed:", e.message);
      return fail("The leads didn't save. Try again.");
    }
  }
  const added = leadIds.filter((m) => !had.has(m));
  if (!(await addLeads(id, added))) return fail("The leads didn't save. Try again.");
  refresh();
  return { ok: true };
}

/**
 * Board: makes a brother one of a committee's leads (or not). Leads can send
 * announcements to their committee and add its meetings to the calendar. A
 * new lead also gets the committee lead role, so they can run check-ins.
 */
export async function setLeadOf(committeeId: string, memberId: string, lead: boolean): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can pick leads.");
  if (![committeeId, memberId].every((id) => typeof id === "string" && UUID.test(id)) || typeof lead !== "boolean") {
    return fail("That didn't look right.");
  }
  const leads = db().from("committee_leads");
  const { error } = lead
    ? await leads.upsert({ committee_id: committeeId, member_id: memberId }, { onConflict: "committee_id,member_id", ignoreDuplicates: true })
    : await leads.delete().eq("committee_id", committeeId).eq("member_id", memberId);
  if (error) {
    console.error("setLeadOf failed:", error.message);
    return fail("That didn't save. Try again.");
  }
  if (lead) {
    const { error: roleError } = await db().from("members").update({ role: "lead" }).eq("id", memberId).eq("role", "member");
    if (roleError) console.error("Making them a committee lead failed:", roleError.message);
  }
  refresh();
  return { ok: true };
}

/** Joins (true) or leaves (false) a committee this quarter. */
export async function joinCommittee(id: string, join: boolean): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first.");
  if (typeof id !== "string" || !UUID.test(id) || typeof join !== "boolean") return fail("That committee doesn't exist.");
  const members = db().from("committee_members");
  if (!join) {
    const { error } = await members.delete().eq("committee_id", id).eq("user_id", viewer.userId);
    if (error) {
      console.error("leaving a committee failed:", error.message);
      return fail("That didn't save. Try again.");
    }
    refresh();
    return { ok: true };
  }
  const { data: committee } = await db()
    .from("committees")
    .select("id")
    .eq("id", id)
    .eq("quarter", quarterOf(new Date()))
    .maybeSingle();
  if (!committee) return fail("That committee isn't running this quarter.");
  const { error } = await members.upsert(
    { committee_id: id, user_id: viewer.userId, member_id: viewer.memberId, email: viewer.email },
    { onConflict: "committee_id,user_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("joining a committee failed:", error.message);
    return fail("That didn't save. Try again.");
  }
  refresh();
  return { ok: true };
}
