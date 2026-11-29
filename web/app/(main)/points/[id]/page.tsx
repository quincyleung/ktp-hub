import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentQuarter, getQuarters, getStandings } from "@/lib/points-data";
import { UUID } from "@/lib/posts";
import { isQuarter } from "@/lib/quarters";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";
import Avatar from "../../../avatar";
import BackButton from "../../../back-button";
import InactiveToggle from "../../../inactive-toggle";
import { BrotherHistory } from "../../../points-manage";
import { QuarterSwitcher, Requirements, Summary } from "../../../points-view";
import { PageSuspense } from "../../../spinner";
import { pageTitle, secondaryButton } from "../../../ui";

export const metadata: Metadata = { title: "Points · KTP Hub" };

// Board only: one brother's Points tab, as they see it, plus where each entry
// came from and a Remove button. The leaderboard and Dues and points open it.
// /points/<id>?q=2026-autumn shows an earlier quarter.
export default function BrotherPointsPage({ params, searchParams }: PageProps<"/points/[id]">) {
  return (
    <PageSuspense label="Loading their points">
      <BackButton />
      <BrotherContent params={params} searchParams={searchParams} />
    </PageSuspense>
  );
}

async function BrotherContent({ params, searchParams }: Pick<PageProps<"/points/[id]">, "params" | "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (viewer.role !== "board") redirect("/points");
  const [{ id }, { q }] = await Promise.all([params, searchParams]);
  if (id === viewer.memberId) redirect(typeof q === "string" ? `/points?q=${q}` : "/points");
  if (!UUID.test(id)) notFound();

  const [{ data: member }, quarters, thisQuarter] = await Promise.all([
    db().from("members").select("name, image_url").eq("id", id).maybeSingle(),
    getQuarters(),
    currentQuarter(),
  ]);
  if (!member) notFound();
  const quarter = isQuarter(q) && quarters.includes(q) ? q : thisQuarter;
  const isCurrent = quarter === thisQuarter;
  const s = await getStandings(quarter, id);
  const name = member.name as string;
  const first = name.split(" ")[0] || name;
  const now = new Date();

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar name={name} imageUrl={(member.image_url as string | null) ?? null} size={56} />
        <div className="min-w-0">
          <h1 className={`${pageTitle} truncate`}>{name}</h1>
          <QuarterSwitcher quarter={quarter} quarters={quarters} base={`/points/${id}`} />
        </div>
      </div>
      {s.failed && (
        <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
          Points couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      {s.inactive && (
        <p className="mt-4 rounded-lg bg-accent/10 px-3 py-2 text-[15px] text-accent">
          {first} {isCurrent ? "is" : "was"} inactive {isCurrent ? "this" : "that"} quarter, so 100 points isn&apos;t
          required and they&apos;re not on the leaderboard.
        </p>
      )}
      {s.mine && (
        <>
          <Summary tally={s.mine} isCurrent={isCurrent} name={first} />
          {s.myRank && (
            <p className="mt-2 text-[15px] text-muted">
              #{s.myRank.rank} on the leaderboard {isCurrent ? "this quarter" : "that quarter"}
            </p>
          )}
          <Requirements tally={s.mine} />
        </>
      )}
      <BrotherHistory items={s.history} now={now.toISOString()} name={first} />
      {isCurrent && (
        <>
          <Link href={`/points/manage?add=${id}`} className={secondaryButton}>
            Add points or dues for {first}
          </Link>
          <InactiveToggle memberId={id} name={first} inactive={s.inactive} />
        </>
      )}
    </>
  );
}
