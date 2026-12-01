import { redirect } from "next/navigation";
import { getGuestBrothers } from "@/lib/guest";
import { currentQuarter, getBoardEntries, getBrothers } from "@/lib/points-data";
import { quarterLabel } from "@/lib/quarters";
import { getViewer } from "@/lib/viewer";
import BackButton from "./back-button";
import PageHeader from "./page-header";
import { ManagePoints, type Group } from "./points-manage";
import { PageSuspense } from "./spinner";
import { errorBox } from "./ui";

// Board only, this quarter: Brothers' points (/points/manage) or Pledges'
// points (/points/pledges, who only pay dues). Everyone's points (tap one to
// see or remove what adds up to them), and adding dues or points to many at
// once. ?add=<member id> opens Add points with them ticked.
export default function ManagePointsPage({
  group,
  searchParams,
}: {
  group: Group;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <PageSuspense>
      <BackButton />
      <ManageContent group={group} searchParams={searchParams} />
    </PageSuspense>
  );
}

async function ManageContent({
  group,
  searchParams,
}: {
  group: Group;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const guest = viewer.role === "guest"; // the board's tools, on the made-up brothers
  if (!guest && viewer.role !== "board") redirect("/points");
  const quarter = await currentQuarter();
  const [all, { add }] = await Promise.all([
    guest
      ? getGuestBrothers(viewer.userId)
      : Promise.all([getBrothers(quarter), getBoardEntries(quarter)]).then(([b, entries]) => ({ ...b, entries })),
    searchParams,
  ]);
  const people = all.people.filter((p) => p.pledge === (group === "pledges"));
  const ids = new Set(people.map((p) => p.id));
  return (
    <>
      <PageHeader title={group === "pledges" ? "Pledges' points" : "Brothers' points"} />
      <p className="mt-1 text-[15px] text-muted">{quarterLabel(quarter)}</p>
      {all.failed && (
        <p role="alert" className={`mt-4 ${errorBox}`}>
          Points couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      <ManagePoints
        group={group}
        people={people}
        entries={all.entries.filter((e) => ids.has(e.memberId))}
        myId={viewer.memberId}
        addFor={typeof add === "string" ? add : null}
        linkRows={!guest}
      />
    </>
  );
}
