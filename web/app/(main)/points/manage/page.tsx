import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentQuarter, getBoardEntries, getDues } from "@/lib/points-data";
import { quarterLabel } from "@/lib/quarters";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import PageHeader from "../../../page-header";
import { memberPoints } from "../../../points-actions";
import { AddPoints, BrotherPoints, DuesList } from "../../../points-manage";
import { PageSuspense } from "../../../spinner";

export const metadata: Metadata = { title: "Dues and points · KTP Hub" };

// Board only, this quarter: any brother's points (to remove what shouldn't
// count), dues, and points that don't come from a check-in.
// ?brother=<id> opens with that brother picked (the leaderboard links here).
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
  if (viewer.role !== "board") redirect("/points");
  const quarter = await currentQuarter();
  const brother = (await searchParams).brother;
  const [{ people, failed }, entries, picked] = await Promise.all([
    getDues(quarter),
    getBoardEntries(quarter),
    typeof brother === "string" ? memberPoints(brother) : null,
  ]);
  const roster = people.map((p) => ({ id: p.id, name: p.name }));
  return (
    <>
      <PageHeader title="Dues and points" />
      <p className="mt-1 text-[15px] text-muted">{quarterLabel(quarter)}</p>
      {failed && (
        <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
          The roster couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      <BrotherPoints
        people={roster}
        initial={picked?.ok && typeof brother === "string" ? { id: brother, ...picked } : null}
      />
      <DuesList people={people} />
      <AddPoints people={roster} entries={entries} />
    </>
  );
}
