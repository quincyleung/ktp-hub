import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { notOver } from "@/lib/calendar-feed";
import { getGoogleEvents } from "@/lib/gcal";
import { quarterLabel, quarterOf } from "@/lib/quarters";
import { committeeCore, withoutCommittee } from "@/lib/rsvp";
import { memberType } from "@/lib/roles";
import { committeeOf, getCommittees } from "@/lib/rsvp-data";
import { db } from "@/lib/supabase";
import { clockTime, dayLabel } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../back-button";
import { AddCommittee, CommitteeEditor, JoinButton } from "../../committees-view";
import PageHeader from "../../page-header";
import PeopleStack from "../../people-stack";
import { PageSuspense } from "../../spinner";
import { card } from "../../ui";

export const metadata: Metadata = { title: "Committees · KTP Hub" };

// This quarter's committees: join the ones you're on, and see who else is.
// Their meetings say "Your committee" on Home and Calendar. The board adds
// them, with suggestions from this quarter's Google Calendar.
export default function CommitteesPage() {
  return (
    <PageSuspense label="Loading committees">
      <BackButton />
      <CommitteesContent />
    </PageSuspense>
  );
}

async function CommitteesContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const isBoard = viewer.role === "board";
  const [{ committees, failed }, events, roster] = await Promise.all([
    getCommittees(viewer),
    getGoogleEvents(),
    // The board picks leads from the roster (not alumni).
    isBoard
      ? db().from("members").select("id, name, role, status").order("name")
      : Promise.resolve({ data: [] as { id: string; name: string; role: string; status: string | null }[] }),
  ]);
  const people = (roster.data ?? [])
    .filter((m) => memberType(m.role as string, m.status as string | null) !== "alumni")
    .map((m) => ({ id: m.id as string, name: m.name as string }));
  const now = new Date(); // getCommittees waited for the request, so the time is real
  const quarter = quarterOf(now);
  const isGuest = viewer.role === "guest";

  // Each committee's next meeting on the calendar.
  const next = new Map<string, (typeof events)[number]>();
  for (const e of events) {
    if (!notOver(e, now)) continue;
    const c = committeeOf(e.title, committees);
    if (c && !next.has(c.id)) next.set(c.id, e);
  }

  // Board: committee meetings on this quarter's calendar that no committee matches yet.
  const suggestions = new Map<string, string>();
  if (isBoard) {
    for (const e of events) {
      if (quarterOf(new Date(e.start)) !== quarter || !/\bcommittee\b/i.test(e.title)) continue;
      if (committeeOf(e.title, committees)) continue;
      const name = withoutCommittee(e.title);
      const core = committeeCore(name);
      if (core && !suggestions.has(core)) suggestions.set(core, name);
    }
  }

  return (
    <>
      <PageHeader title="Committees" />
      <p className="mt-1 text-[15px] text-muted">
        {quarterLabel(quarter)}. Join the ones you&apos;re on, and their meetings say &ldquo;Your committee&rdquo; on the
        calendar.
        {isGuest && " As a guest, joining only counts for you."}
      </p>
      {failed && (
        <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
          Committees couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}

      {committees.length === 0 && !failed ? (
        <p className="mt-6 text-muted">
          {isBoard ? "No committees yet this quarter. Add them below." : "The board hasn't added this quarter's committees yet."}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {committees.map((c) => {
            const meeting = next.get(c.id);
            return (
              <li key={c.id} className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold leading-snug">{c.name}</h2>
                    <p className="text-[15px] text-muted">
                      {c.count} {c.count === 1 ? "member" : "members"}
                      {c.leads.length > 0 && <> · Led by {c.leads.map((l) => l.name.split(" ")[0]).join(" & ")}</>}
                    </p>
                  </div>
                  <JoinButton id={c.id} name={c.name} joined={c.mine} />
                </div>
                {meeting && (
                  <p className="mt-2 text-[15px]">
                    <span className="text-muted">Next meeting: </span>
                    <Link
                      href={`/calendar?day=${meeting.day}`}
                      className="font-semibold text-accent underline underline-offset-2"
                    >
                      {dayLabel(meeting.day, now)}
                      {!meeting.allDay && `, ${clockTime(new Date(meeting.start))}`}
                    </Link>
                  </p>
                )}
                {c.members.length > 0 && <PeopleStack title={`See who's on it (${c.members.length})`} people={c.members} />}
                {isBoard && (
                  <CommitteeEditor id={c.id} name={c.name} aliases={c.aliases} leads={c.leads} people={people} />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {isBoard && <AddCommittee suggestions={[...suggestions.values()]} />}
    </>
  );
}
