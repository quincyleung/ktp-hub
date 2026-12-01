import { redirect } from "next/navigation";
import { getCalendar } from "@/lib/posts";
import { withRsvps } from "@/lib/rsvp-data";
import { getViewer } from "@/lib/viewer";
import CalendarSubscribe from "../../calendar-subscribe";
import CalendarView from "../../calendar-view";
import PageHeader from "../../page-header";
import { PageSuspense } from "../../spinner";
import LoadError from "../../load-error";

// /calendar?day=2026-11-19 opens on that day (reminders link here).
export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <PageSuspense label="Loading the calendar">
      <CalendarContent searchParams={searchParams} />
    </PageSuspense>
  );
}

async function CalendarContent({ searchParams }: Pick<PageProps<"/calendar">, "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const [{ now, items: events, failed }, { day }] = await Promise.all([getCalendar(viewer.role === "guest"), searchParams]);
  const items = await withRsvps(events, viewer, now);
  const initialDay = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
  return (
    <>
      <PageHeader title="Calendar">
        <CalendarSubscribe />
      </PageHeader>
      {failed && (
        <LoadError className="mt-4">Board posts couldn&apos;t load.</LoadError>
      )}
      <CalendarView items={items} nowIso={now.toISOString()} initialDay={initialDay} />
    </>
  );
}
