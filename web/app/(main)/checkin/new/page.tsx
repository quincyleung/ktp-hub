import { redirect } from "next/navigation";
import { guestCheckins } from "@/lib/guest";
import { CHECKIN_DAYS_AHEAD, CHECKIN_SOON_DAYS, getCheckinEvents, getCheckins, currentQuarter, ledMeetings } from "@/lib/points-data";
import { sampleEvents } from "@/lib/sample-events";
import { clockTime, dayKey, dayLabel } from "@/lib/time";
import { canRunCheckins, getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import PageHeader from "../../../page-header";
import { CheckinList } from "../../../points-view";
import { PageSuspense } from "../../../spinner";
import StartCheckin from "../../../start-checkin";
import { sectionTitle } from "../../../ui";

export default function NewCheckinPage() {
  return (
    <PageSuspense>
      <BackButton />
      <NewCheckinContent />
    </PageSuspense>
  );
}

async function NewCheckinContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const guest = viewer.role === "guest"; // the board's form, on made-up events; theirs stays on their phone
  if (!guest && !canRunCheckins(viewer)) redirect("/checkin");
  const now = new Date();
  const [events, checkins] = await Promise.all([
    guest
      ? getCheckinEvents(() => sampleEvents(now))
      : getCheckinEvents().then((all) => (viewer.role === "lead" ? ledMeetings(all, viewer) : all)),
    guest ? guestCheckins(now) : currentQuarter().then((q) => getCheckins(q, viewer.role === "lead" ? viewer.memberId : null)),
  ]);
  const daysOut = (n: number) => dayKey(new Date(now.getTime() + n * 24 * 60 * 60 * 1000));
  const open = checkins.filter((c) => Date.parse(c.startsAt) <= now.getTime() && now.getTime() < Date.parse(c.endsAt));
  return (
    <>
      <PageHeader title="Run a check-in" />
      {open.length > 0 && (
        <section className="mt-4">
          <h2 className={sectionTitle}>Open now</h2>
          <CheckinList checkins={open} now={now} />
        </section>
      )}
      <StartCheckin
        isLead={viewer.role === "lead"}
        soonLast={daysOut(CHECKIN_SOON_DAYS)}
        laterFirst={daysOut(CHECKIN_SOON_DAYS + 1)}
        lastDay={daysOut(CHECKIN_DAYS_AHEAD)}
        events={events.map((e) => ({
          key: e.key,
          title: e.title,
          type: e.type,
          day: e.day,
          when: dayLabel(e.day, now),
          time: `${clockTime(new Date(e.start))} – ${clockTime(new Date(e.end!))}${e.location ? ` · ${e.location}` : ""}`,
        }))}
      />
    </>
  );
}
