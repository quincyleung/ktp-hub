import { redirect } from "next/navigation";
import { currentQuarter, getCheckins, getQuarters } from "@/lib/points-data";
import { isQuarter, quarterLabel } from "@/lib/quarters";
import { canRunCheckins, getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import PageHeader from "../../../page-header";
import { CheckinList } from "../../../points-view";
import { PageSuspense } from "../../../spinner";
import { panel } from "../../../ui";

// A quarter's check-ins, newest first: all of them for the board, a committee
// lead's own for a lead. Opened from the Board (or Check-ins) tab on Points.
// /points/checkins?q=2026-autumn shows an earlier quarter.
export default function CheckinsPage({ searchParams }: PageProps<"/points/checkins">) {
  return (
    <PageSuspense>
      <BackButton />
      <CheckinsContent searchParams={searchParams} />
    </PageSuspense>
  );
}

async function CheckinsContent({ searchParams }: Pick<PageProps<"/points/checkins">, "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (!canRunCheckins(viewer)) redirect("/points");
  const [{ q }, quarters, thisQuarter] = await Promise.all([searchParams, getQuarters(), currentQuarter()]);
  const quarter = isQuarter(q) && quarters.includes(q) ? q : thisQuarter;
  const checkins = await getCheckins(quarter, viewer.role === "lead" ? viewer.memberId : null);
  const now = new Date();
  return (
    <>
      <PageHeader title="Check-ins" />
      <p className="mt-1 text-[15px] text-muted">{quarterLabel(quarter)}</p>
      {checkins.length > 0 ? (
        <CheckinList checkins={checkins} now={now} />
      ) : (
        <p className={`${panel} mt-4 px-4 py-4 text-muted`}>None yet.</p>
      )}
    </>
  );
}
