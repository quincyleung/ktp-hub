import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPeople } from "@/lib/people";
import { SAMPLE_PROFILES } from "@/lib/sample-people";
import { getViewer } from "@/lib/viewer";
import PageHeader from "../../page-header";
import PeopleView from "../../people-view";
import { PageSuspense } from "../../spinner";

export const metadata: Metadata = { title: "People · KTP Hub" };

export default function PeoplePage() {
  return (
    <PageSuspense label="Loading the directory">
      <PageHeader title="People">
        <Link href="/committees" className="text-[15px] font-semibold text-accent">
          Committees
        </Link>
      </PageHeader>
      <PeopleContent />
    </PageSuspense>
  );
}

// The roster has members' names and emails, so guests get made-up sample people instead.
async function PeopleContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (viewer.role === "guest") {
    return (
      <>
        <p className="mt-1 text-sm text-muted">Sample profiles for guests.</p>
        <PeopleView people={SAMPLE_PROFILES} isBoard={false} myId={null} />
      </>
    );
  }
  const { people, failed } = await getPeople();
  if (failed) {
    return (
      <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
        The directory couldn&apos;t load. Close and reopen the app to try again.
      </p>
    );
  }
  return <PeopleView people={people} isBoard={viewer.role === "board"} myId={viewer.memberId} />;
}
