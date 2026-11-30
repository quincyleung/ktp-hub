import "server-only";
import { connection } from "next/server";
import { quarterOf } from "./quarters";
import { memberType, type MemberType } from "./roles";
import { db } from "./supabase";

export type Person = {
  id: string;
  name: string;
  email: string;
  year: string | null;
  type: MemberType;
  imageUrl: string | null;
  pronouns: string | null;
  major: string | null;
};

/** A row in the People directory: enough to filter by major, minor, year and interests. */
export type DirectoryPerson = Person & { minor: string | null; interests: string[] };

export type Profile = Person & {
  minor: string | null;
  hometown: string | null;
  pledgeClass: string | null;
  linkedin: string | null;
  interests: string[];
  about: string | null;
  isLead: boolean; // a committee lead: can run check-ins for committee meetings
  phone: string | null; // "+13125550100"
  instagram: string | null; // handle, without the @
};

type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

function toPerson(m: Row): Person {
  return {
    id: m.id as string,
    name: m.name as string,
    email: m.email as string,
    year: text(m.year),
    type: memberType(m.role as string, m.status as string | null),
    imageUrl: text(m.image_url),
    pronouns: text(m.pronouns),
    major: text(m.major),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Everyone on the roster, A to Z. Only shown to members. */
export async function getPeople(): Promise<{ people: DirectoryPerson[]; failed: boolean }> {
  const { data, error } = await db()
    .from("members")
    .select("id, name, email, year, status, role, image_url, pronouns, major, minor, interests")
    .order("name", { ascending: true });
  if (error) console.error("Loading people failed:", error.message);
  const people = (data ?? []).map((m) => ({
    ...toPerson(m),
    minor: text(m.minor),
    interests: Array.isArray(m.interests) ? (m.interests as string[]) : [],
  }));
  return { people, failed: !!error };
}

/** One member's full profile. */
export async function getProfile(id: string): Promise<Profile | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await db()
    .from("members")
    .select(
      "id, name, email, year, status, role, image_url, pronouns, major, minor, hometown, pledge_class, linkedin, interests, about, phone, instagram",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) console.error("Loading a profile failed:", error.message);
  if (!data) return null;
  return {
    ...toPerson(data),
    minor: text(data.minor),
    hometown: text(data.hometown),
    pledgeClass: text(data.pledge_class),
    linkedin: text(data.linkedin),
    interests: Array.isArray(data.interests) ? (data.interests as string[]) : [],
    about: text(data.about),
    isLead: data.role === "lead",
    phone: text(data.phone),
    instagram: text(data.instagram),
  };
}

/** Poster names, photos and badges for the feed, by email. */
export async function getAuthors(emails: string[]) {
  const unique = [...new Set(emails.filter(Boolean))];
  const authors = new Map<string, Person>();
  if (unique.length === 0) return authors;
  const { data, error } = await db()
    .from("members")
    .select("id, name, email, email_lower, year, status, role, image_url, pronouns, major")
    .in("email_lower", unique);
  if (error) console.error("Loading authors failed:", error.message);
  for (const m of data ?? []) authors.set(m.email_lower as string, toPerson(m));
  return authors;
}

export type MemberCommittee = { name: string; lead: boolean };

/** The committees someone is on or leads this quarter, A to Z (for their profile). */
export async function getMemberCommittees(memberId: string): Promise<MemberCommittee[]> {
  await connection();
  const quarter = quarterOf(new Date());
  type Row = { committees: { name: string; quarter: string } | null };
  const [joined, led] = await Promise.all([
    db()
      .from("committee_members")
      .select("committees!inner(name, quarter)")
      .eq("member_id", memberId)
      .eq("committees.quarter", quarter),
    db()
      .from("committee_leads")
      .select("committees!inner(name, quarter)")
      .eq("member_id", memberId)
      .eq("committees.quarter", quarter),
  ]);
  if (joined.error) console.error("Loading someone's committees failed:", joined.error.message);
  if (led.error) console.error("Loading someone's committees (leads) failed:", led.error.message);
  const names = (rows: unknown) => ((rows as Row[] | null) ?? []).flatMap((r) => (r.committees ? [r.committees.name] : []));
  const leads = new Set(names(led.data));
  return [...new Set([...names(joined.data), ...leads])]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, lead: leads.has(name) }));
}
