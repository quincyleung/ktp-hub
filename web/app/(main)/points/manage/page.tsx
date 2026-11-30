import { redirect } from "next/navigation";
import { getGuestBrothers } from "@/lib/guest";
import { currentQuarter, getBoardEntries, getBrothers } from "@/lib/points-data";
import { quarterLabel } from "@/lib/quarters";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import PageHeader from "../../../page-header";
import { ManagePoints } from "../../../points-manage";
import { PageSuspense } from "../../../spinner";
import { errorBox } from "../../../ui";

// Board only, this quarter: everyone's points (tap one to see or remove
// what adds up to them), and adding dues or points to many brothers at once.
// /points/manage?add=<member id> opens Add points with that brother ticked.
export default function ManagePointsPage({ searchParams }: PageProps<"/points/manage">) {
  return (
    <PageSuspense>
      <BackButton />
      <ManageContent searchParams={searchParams} />
    </PageSuspense>
  );
}

async function ManageContent({ searchParams }: Pick<PageProps<"/points/manage">, "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const guest = viewer.role === "guest"; // the board's tools, on the made-up brothers
  if (!guest && viewer.role !== "board") redirect("/points");
  const quarter = await currentQuarter();
  const [brothers, { add }] = await Promise.all([
    guest
      ? getGuestBrothers(viewer.userId)
      : Promise.all([getBrothers(quarter), getBoardEntries(quarter)]).then(([b, entries]) => ({ ...b, entries })),
    searchParams,
  ]);
  const { people, entries, failed } = brothers;
  return (
    <>
      <PageHeader title="Brothers&apos; points" />
      <p className="mt-1 text-[15px] text-muted">{quarterLabel(quarter)}</p>
      {failed && (
        <p role="alert" className={`mt-4 ${errorBox}`}>
          Points couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      <ManagePoints
        people={people}
        entries={entries}
        myId={viewer.memberId}
        addFor={typeof add === "string" ? add : null}
        linkRows={!guest}
      />
    </>
  );
}
