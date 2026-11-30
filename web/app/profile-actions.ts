"use server";

import { refresh } from "next/cache";
import { isGradYear, MAX_LIST, MAX_NAME, normalizeInstagram, normalizePhone, splitList } from "@/lib/profile-fields";
import { quarterOf } from "@/lib/quarters";
import { GUEST_PROFILE_ID, saveGuestProfile } from "@/lib/guest";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";

export type ProfileResult = { ok: true; id: string } | { ok: false; error: string };

class Invalid extends Error {}

type Values = Record<string, string | string[] | null>;

const LIMITS = {
  pronouns: 30,
  hometown: 100,
  pledge_class: 60,
  about: 1000,
} as const;

const LABELS: Record<keyof typeof LIMITS, string> = {
  pronouns: "Pronouns",
  hometown: "Hometown",
  pledge_class: "Pledge class",
  about: "About me",
};

// Accepts "linkedin.com/in/name" or a full link, and only LinkedIn links.
function linkedinUrl(raw: string): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new Invalid("That doesn't look like a LinkedIn link.");
  }
  const host = url.hostname.toLowerCase();
  if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) {
    throw new Invalid("The LinkedIn link should start with linkedin.com/in/.");
  }
  url.protocol = "https:";
  const link = url.toString();
  if (link.length > 200) throw new Invalid("That LinkedIn link is too long.");
  return link;
}

// One box per major or minor; a comma typed inside a box also splits it.
// Saved as one line, e.g. "Computer Science, Economics".
function nameList(raw: FormDataEntryValue[], noun: string, required: boolean): string | null {
  const list = [
    ...new Set(raw.flatMap((v) => splitList(String(v))).map((s) => s.replace(/\s+/g, " "))),
  ];
  if (required && list.length === 0) throw new Invalid(`Add your ${noun}. "Undeclared" is fine.`);
  if (list.length > MAX_LIST) throw new Invalid(`Add up to ${MAX_LIST} ${noun}s.`);
  if (list.some((s) => s.length > MAX_NAME)) {
    throw new Invalid(`Keep each ${noun} under ${MAX_NAME} characters.`);
  }
  return list.length > 0 ? list.join(", ") : null;
}

// Graduation year, majors and minors: asked at onboarding, editable on the profile.
function readBasics(form: FormData): Values {
  const year = String(form.get("year") ?? "").trim();
  if (!isGradYear(year)) throw new Invalid("Choose your graduation year.");
  return {
    year,
    major: nameList(form.getAll("major"), "major", true),
    minor: nameList(form.getAll("minor"), "minor", false),
  };
}

function readText(form: FormData, names: (keyof typeof LIMITS)[]): Values {
  const values: Values = {};
  for (const name of names) {
    const v = String(form.get(name) ?? "").trim();
    if (v.length > LIMITS[name]) throw new Invalid(`Keep ${LABELS[name]} under ${LIMITS[name]} characters.`);
    values[name] = v || null;
  }
  return values;
}

// The profile in onboarding's three steps; Edit profile saves all of it at once.

// Step 1: photo (saved separately), pronouns, graduation year, majors, minors.
function readStepOne(form: FormData): Values {
  return { ...readBasics(form), ...readText(form, ["pronouns"]) };
}

// Step 2 (all optional): hometown, pledge class, LinkedIn, phone, Instagram.
function readStepTwo(form: FormData): Values {
  const values = readText(form, ["hometown", "pledge_class"]);
  values.linkedin = linkedinUrl(String(form.get("linkedin") ?? "").trim());

  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (phone === "") throw new Invalid("That phone number doesn't look right. Include the area code.");
  values.phone = phone;
  const instagram = normalizeInstagram(String(form.get("instagram") ?? ""));
  if (instagram === "") throw new Invalid("That Instagram doesn't look right. Use your handle, like @name.");
  values.instagram = instagram;
  return values;
}

// Step 3 (all optional): interests and About me.
function readStepThree(form: FormData): Values {
  const values = readText(form, ["about"]);
  const interests = splitList(String(form.get("interests") ?? ""));
  if (interests.length > 10) throw new Invalid("Pick up to 10 interests.");
  if (interests.some((s) => s.length > 30)) throw new Invalid("Keep each interest under 30 characters.");
  values.interests = [...new Set(interests)];
  return values;
}

const ONBOARDING_STEPS = [readStepOne, readStepTwo, readStepThree];

function readProfile(form: FormData): Values {
  return Object.assign({}, ...ONBOARDING_STEPS.map((read) => read(form)));
}

// Guests aren't on the roster, so they give their name (on the first step and in Edit).
function readName(form: FormData): Values {
  const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!name) throw new Invalid("Add your name.");
  if (name.length > 80) throw new Invalid("Keep your name under 80 characters.");
  return { name };
}

// Members edit only their own row. The roster import keeps what they enter.
// Guests save to their own profile, which only they see.
async function save(
  form: FormData,
  read: (form: FormData) => Values,
  what: string,
  withName = false,
): Promise<ProfileResult> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first." };
  const guest = viewer.role === "guest";
  if (!guest && !viewer.memberId) return { ok: false, error: "Only chapter members have profiles." };

  let values: Values;
  try {
    values = { ...(guest && withName ? readName(form) : {}), ...read(form) };
  } catch (err) {
    if (err instanceof Invalid) return { ok: false, error: err.message };
    throw err;
  }

  if (guest) {
    if (!(await saveGuestProfile(viewer.userId, values))) {
      return { ok: false, error: "Your profile couldn't be saved. Try again." };
    }
    return { ok: true, id: GUEST_PROFILE_ID };
  }

  const { error } = await db().from("members").update(values).eq("id", viewer.memberId!);
  if (error) {
    console.error(`${what} failed:`, error.message);
    return { ok: false, error: "Your profile couldn't be saved. Try again." };
  }
  return { ok: true, id: viewer.memberId! };
}

export async function updateProfile(form: FormData): Promise<ProfileResult> {
  const result = await save(form, readProfile, "updateProfile", true);
  if (result.ok) refresh();
  return result;
}

// One onboarding step (1, 2 or 3). The photo goes straight from the browser
// to the sign-in account.
export async function saveOnboardingStep(step: number, form: FormData): Promise<ProfileResult> {
  const read = Number.isInteger(step) ? ONBOARDING_STEPS[step - 1] : undefined;
  if (!read) return { ok: false, error: "That didn't look right." };
  return save(form, read, `onboarding step ${step}`, step === 1);
}

// Board only: makes a brother a committee lead (they can run check-ins for
// committee meetings) or takes it away. Board members can lead a committee too;
// their own role stays board, and turning it off just ends leading committees.
export async function setCommitteeLead(memberId: string, lead: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "board") return { ok: false, error: "Only the board can choose committee leads." };
  if (typeof memberId !== "string" || !/^[0-9a-f-]{36}$/i.test(memberId) || typeof lead !== "boolean") {
    return { ok: false, error: "That didn't look right." };
  }
  const { data: who, error: whoError } = await db().from("members").select("role").eq("id", memberId).maybeSingle();
  if (whoError) console.error("setCommitteeLead lookup failed:", whoError.message);
  if (!who) return { ok: false, error: whoError ? "That couldn't be saved. Try again." : "That brother isn't on the roster." };
  if (who.role !== "board") {
    const { error } = await db()
      .from("members")
      .update({ role: lead ? "lead" : "member" })
      .eq("id", memberId)
      .in("role", ["member", "lead"]);
    if (error) {
      console.error("setCommitteeLead failed:", error.message);
      return { ok: false, error: "That couldn't be saved. Try again." };
    }
  }
  // No longer a lead: no longer leading any of this quarter's committees either.
  if (!lead) {
    const { data: committees } = await db().from("committees").select("id").eq("quarter", quarterOf(new Date()));
    const ids = (committees ?? []).map((c) => c.id as string);
    const { error: leadsError } = ids.length
      ? await db().from("committee_leads").delete().eq("member_id", memberId).in("committee_id", ids)
      : { error: null };
    if (leadsError) console.error("Removing them as a committee's lead failed:", leadsError.message);
  }
  refresh();
  return { ok: true };
}
