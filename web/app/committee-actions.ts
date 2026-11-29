"use server";

import { refresh } from "next/cache";
import { UUID } from "@/lib/posts";
import { quarterOf } from "@/lib/quarters";
import { splitNames } from "@/lib/rsvp";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";

// Committees: the board adds this quarter's; anyone signed in joins or leaves.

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

async function boardOnly() {
  const viewer = await getViewer();
  return viewer?.role === "board" ? viewer : null;
}

/** Board: adds a committee for this quarter. `otherNames` is comma-separated. */
export async function addCommittee(name: string, otherNames = ""): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can add committees.");
  const names = cleanNames(name, otherNames);
  if (typeof names === "string") return fail(names);
  const { error } = await db()
    .from("committees")
    .insert({ quarter: quarterOf(new Date()), ...names, created_by: viewer.memberId });
  if (error?.code === "23505") return fail(`There's already a committee called ${names.name}.`);
  if (error) {
    console.error("addCommittee failed:", error.message);
    return fail("The committee couldn't be added. Try again.");
  }
  refresh();
  return { ok: true };
}

/** Board: renames a committee or changes its other names. */
export async function updateCommittee(id: string, name: string, otherNames: string): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can change committees.");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That committee doesn't exist.");
  const names = cleanNames(name, otherNames);
  if (typeof names === "string") return fail(names);
  const { error } = await db().from("committees").update(names).eq("id", id);
  if (error?.code === "23505") return fail(`There's already a committee called ${names.name}.`);
  if (error) {
    console.error("updateCommittee failed:", error.message);
    return fail("The changes didn't save. Try again.");
  }
  refresh();
  return { ok: true };
}

/** Board: removes a committee and everyone's place on it. */
export async function removeCommittee(id: string): Promise<Result> {
  const viewer = await boardOnly();
  if (!viewer) return fail("Only the board can remove committees.");
  if (typeof id !== "string" || !UUID.test(id)) return fail("That committee doesn't exist.");
  const { error } = await db().from("committees").delete().eq("id", id);
  if (error) {
    console.error("removeCommittee failed:", error.message);
    return fail("The committee couldn't be removed. Try again.");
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
    { committee_id: id, user_id: viewer.userId, member_id: viewer.memberId },
    { onConflict: "committee_id,user_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("joining a committee failed:", error.message);
    return fail("That didn't save. Try again.");
  }
  refresh();
  return { ok: true };
}
