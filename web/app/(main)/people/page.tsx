import { redirect } from "next/navigation";
import { readFilters } from "@/lib/directory";
import { getGuestProfileRow, GUEST_PROFILE_ID, guestProfile } from "@/lib/guest";
import { getPeople } from "@/lib/people";
import { currentQuarter, getInactive } from "@/lib/points-data";
import { SAMPLE_INACTIVE, SAMPLE_PROFILES } from "@/lib/sample-people";
import { getViewer } from "@/lib/viewer";
import PageHeader from "../../page-header";
import PeopleView from "../../people-view";
import { PageSuspense } from "../../spinner";
import { errorBox } from "../../ui";

export default function PeoplePage({ searchParams }: PageProps<"/people">) {
  return (
    <PageSuspense label="Loading the directory">
      <PageHeader title="People" />
      <PeopleContent searchParams={searchParams} />
    </PageSuspense>
  );
}

// The roster has members' names and emails, so guests get made-up sample people instead.
async function PeopleContent({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  // ?major=economics&year=2027&interest=tennis
  const filters = readFilters(await searchParams);
  // Guests: the made-up brothers, and themselves once they've set up a profile.
  if (viewer.role === "guest") {
    const { row } = await getGuestProfileRow(viewer.userId);
    const people = [
      ...SAMPLE_PROFILES.map((p) => ({ ...p, inactive: SAMPLE_INACTIVE.has(p.id) })),
      ...(row ? [guestProfile(row, viewer.email)] : []),
    ].sort((a, b) => a.name.localeCompare(b.name));
    return <PeopleView people={people} isBoard={false} myId={row ? GUEST_PROFILE_ID : null} initialFilters={filters} />;
  }
  // Marked inactive this quarter, like on Brothers' points.
  const [{ people, failed }, inactive] = await Promise.all([getPeople(), currentQuarter().then(getInactive)]);
  if (failed) {
    return (
      <p role="alert" className={`mt-4 ${errorBox}`}>
        The directory couldn&apos;t load. Close and reopen the app to try again.
      </p>
    );
  }
  return (
    <PeopleView people={people.map((p) => ({ ...p, inactive: inactive.has(p.id) }))} isBoard={viewer.role === "board"} myId={viewer.memberId} initialFilters={filters} />
  );
}
