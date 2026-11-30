import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { isOpen, notOpenYet } from "@/lib/checkin";
import { requirement, type Category } from "@/lib/points";
import { SAMPLE_EVENT } from "@/lib/sample-points";
import { SAMPLE_CODE, spacedCode } from "@/lib/scan";
import { db } from "@/lib/supabase";
import { clockTime, timeOrDate } from "@/lib/time";
import { BrandMark } from "../../../page-header";
import LinkCheckin from "../../../link-checkin";
import { PageSuspense } from "../../../spinner";
import { card, primaryButton } from "../../../ui";

// Where a check-in QR code's link goes when it's scanned with a phone's own
// Camera app (or the link is shared in a group chat). On iPhone that opens
// Safari, where the brother isn't signed in (the home-screen app keeps its own
// sign-in), so point them back to the app with the code to type. Signed in
// here (say, on Android), it shows the event and one tap checks in.
export default function CodeLinkPage({ params }: PageProps<"/c/[code]">) {
  return (
    <PageSuspense>
      <CodeLink params={params} />
    </PageSuspense>
  );
}

type Found = { title: string; category: Category; points: number; ends_at: string; starts_at: string };

async function findCheckin(code: string): Promise<Found | null> {
  await connection(); // open or closed depends on the time now
  if (code === SAMPLE_CODE) {
    const now = Date.now();
    return {
      ...SAMPLE_EVENT,
      starts_at: new Date(now - 60_000).toISOString(),
      ends_at: new Date(now + 60 * 60_000).toISOString(),
    };
  }
  const { data } = await db()
    .from("checkins")
    .select("title, category, points, starts_at, ends_at")
    .eq("code", code)
    .maybeSingle();
  return (data as Found | null) ?? null;
}

async function CodeLink({ params }: Pick<PageProps<"/c/[code]">, "params">) {
  const [{ userId }, { code: raw }] = await Promise.all([auth(), params]);
  const code = raw.toUpperCase();
  if (!/^[A-Z]{6}$/.test(code)) notFound();

  if (userId) {
    const c = await findCheckin(code);
    const open = c && isOpen(c);
    const ahead = !!c && notOpenYet(c);
    return (
      <section className="pt-6 text-center">
        <h1 className="text-[26px] font-bold tracking-tight">{c ? c.title : "Check in"}</h1>
        {c && (
          <p className="mt-1 text-muted">
            {requirement(c.category).label} · {c.points} points ·{" "}
            {open
              ? `open until ${clockTime(new Date(c.ends_at))}`
              : ahead
                ? `opens ${timeOrDate(new Date(c.starts_at), new Date())}`
                : `closed at ${clockTime(new Date(c.ends_at))}`}
          </p>
        )}
        {!c ? (
          <p className="mt-4">That code doesn&apos;t match any check-in. Check the link, or type the code in Check in.</p>
        ) : open ? (
          <LinkCheckin scanned={`/c/${code}`} />
        ) : ahead ? (
          <p className="mt-4">Check-in for this event hasn&apos;t opened yet.</p>
        ) : (
          <p className="mt-4">Check-in for this event is over.</p>
        )}
      </section>
    );
  }
  return (
    <section className="flex flex-1 flex-col items-center justify-center py-10 text-center">
      <BrandMark size={64} />
      <h1 className="mt-6 text-[26px] font-bold tracking-tight">Check in with KTP Hub</h1>
      <div className={`${card} mt-6 text-left`}>
        <p>
          Open <strong>KTP Hub</strong> from your home screen, tap the round <strong>Check in</strong> button, and
          scan the code again, or type this code:
        </p>
        <p className="mt-3 text-center font-mono text-[30px] font-bold tracking-[0.2em]">{spacedCode(code)}</p>
        <p className="mt-2 text-[15px] text-muted">
          This link opened in the browser, where you&apos;re not signed in.
        </p>
      </div>
      <Link href="/" className={primaryButton}>
        Don&apos;t have the app? Get it here
      </Link>
    </section>
  );
}
