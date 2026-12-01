import { timingSafeEqual } from "node:crypto";
import { cleanUp } from "@/lib/cleanup";
import { sendDueReminders } from "@/lib/posts";

// A timer in Supabase (pg_cron) calls this every 5 minutes with the shared
// secret, and it sends any event reminders that are due (and, hourly, cleans up). Without the secret,
// nothing happens. Each reminder goes out once, so extra calls are harmless.
function allowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(req: Request) {
  if (!allowed(req)) return Response.json({ error: "Not allowed." }, { status: 401 });
  try {
    const sent = await sendDueReminders();
    // Once an hour (the call in the first 5 minutes), clear out old guest
    // posts and uploads that never made it onto a post. It never holds up reminders.
    let cleaned: Awaited<ReturnType<typeof cleanUp>> | null = null;
    if (new Date().getUTCMinutes() < 5) {
      cleaned = await cleanUp().catch((err) => {
        console.error("Cleaning up failed:", err);
        return null;
      });
    }
    return Response.json({ sent, cleaned });
  } catch (err) {
    console.error("Sending reminders failed:", err);
    return Response.json({ error: "Sending reminders failed." }, { status: 500 });
  }
}
