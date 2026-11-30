"use server";

import { refresh } from "next/cache";
import { notOver } from "@/lib/calendar-feed";
import { MAX_REASON } from "@/lib/rsvp";
import { eventsFor } from "@/lib/sample-events";
import { db } from "@/lib/supabase";
import { getViewer, type Viewer } from "@/lib/viewer";

type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

/** The Google Calendar event an RSVP is for (a made-up one, for guests). */
async function findEvent(eventId: string, viewer: Viewer) {
  return (await eventsFor(viewer)).find((e) => e.id === eventId) ?? null;
}

/**
 * Says you're going (true), can't go (false), or takes your answer back
 * (null). Anyone signed in can answer; guests' answers only count for them.
 * `reason`: why you can't go (optional; only with false).
 */
export async function setRsvp(eventId: string, going: boolean | null, reason: string | null = null): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return fail("Sign in first.");
  if (typeof eventId !== "string" || eventId.length < 3 || eventId.length > 400) return fail("That event doesn't exist.");
  if (going !== null && typeof going !== "boolean") return fail("That didn't look right.");
  if (reason !== null && typeof reason !== "string") return fail("That didn't look right.");
  const why = going === false ? reason?.trim().replace(/\s+/g, " ") || null : null;
  if (why && why.length > MAX_REASON) return fail(`Keep it under ${MAX_REASON} characters.`);

  const rsvps = db().from("rsvps");
  if (going === null) {
    const { error } = await rsvps.delete().eq("event_id", eventId).eq("user_id", viewer.userId);
    if (error) {
      console.error("setRsvp delete failed:", error.message);
      return fail("That didn't save. Try again.");
    }
    refresh();
    return { ok: true };
  }

  const event = await findEvent(eventId, viewer);
  if (!event) return fail("That event isn't on the calendar anymore.");
  if (!notOver(event, new Date())) return fail(`${event.title} is over.`);
  const { error } = await rsvps.upsert(
    {
      event_id: eventId,
      user_id: viewer.userId,
      member_id: viewer.memberId,
      email: viewer.email.toLowerCase(),
      going,
      reason: why,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "event_id,user_id" },
  );
  if (error) {
    console.error("setRsvp failed:", error.message);
    return fail("That didn't save. Try again.");
  }
  refresh();
  return { ok: true };
}
