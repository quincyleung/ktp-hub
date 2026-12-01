import Link from "next/link";
import { redirect } from "next/navigation";
import { notOver } from "@/lib/calendar-feed";
import { getGoogleEvents } from "@/lib/gcal";
import { sampleEvents } from "@/lib/sample-events";
import { quarterLabel, quarterOf } from "@/lib/quarters";
import { memberType } from "@/lib/roles";
import { addCalendarCommittees, committeeOf, getCommittees } from "@/lib/rsvp-data";
import { db } from "@/lib/supabase";
import { clockTime, dayLabel } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../back-button";
import { CommitteeEditor, CommitteesHeader, JoinButton } from "../../committees-view";
import PeopleStack from "../../people-stack";
import { PageSuspense } from "../../spinner";
import { card } from "../../ui";
import LoadError from "../../load-error";
import EmptyState from "../../empty-state";
import { PeopleIcon } from "../../icons";

// This quarter's committees, straight from the calendar (each meeting with
// "Committee" in its title): join the ones you're on, and see who else is.
// Their meetings say "Your committee" on Home and Calendar. The board can
// add one that isn't on the calendar, rename them, and pick leads.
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
  // New committees come from the chapter's real calendar; guests see made-up meetings.
  const real = await getGoogleEvents();
  await addCalendarCommittees(real);
  const events = viewer.role === "guest" ? await sampleEvents() : real;
  const [{ committees, failed }, roster] = await Promise.all([
    getCommittees(viewer),
    // The board picks leads from the roster (not alumni).
    isBoard
      ? db().from("members").select("id, name, role, status, image_url").order("name")
      : Promise.resolve({ data: [] as { id: string; name: string; role: string; status: string | null; image_url: string | null }[] }),
  ]);
  const people = (roster.data ?? [])
    .filter((m) => memberType(m.role as string, m.status as string | null) !== "alumni")
    .map((m) => ({ id: m.id as string, name: m.name as string, imageUrl: (m.image_url as string | null) ?? null }));
  const now = new Date(); // getCommittees waited for the request, so the time is real
  const quarter = quarterOf(now);

  // Each committee's next meeting on the calendar.
  const next = new Map<string, (typeof events)[number]>();
  for (const e of events) {
    if (!notOver(e, now)) continue;
    const c = committeeOf(e.title, committees);
    if (c && !next.has(c.id)) next.set(c.id, e);
  }

  return (
    <>
      <CommitteesHeader canAdd={isBoard} people={people}>
        <p className="mt-1 text-[15px] text-muted">
          {quarterLabel(quarter)}
        </p>
      </CommitteesHeader>
      {failed && (
        <LoadError className="mt-4">Committees couldn&apos;t load.</LoadError>
      )}

      {committees.length === 0 && !failed ? (
        <EmptyState icon={PeopleIcon} className="mt-4">
          No committee meetings on the calendar yet this quarter.
        </EmptyState>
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
                  <JoinButton id={c.id} name={c.name} joined={c.mine} leading={c.leading} />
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
                {c.members.length > 0 && <PeopleStack title={`See who's in it (${c.members.length})`} heading={`${c.name} (${c.members.length})`} people={c.members} />}
                {isBoard && (
                  <CommitteeEditor id={c.id} name={c.name} aliases={c.aliases} leads={c.leads} people={people} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
