import Link from "next/link";
import { redirect } from "next/navigation";
import { notOver } from "@/lib/calendar-feed";
import { eventsFor } from "@/lib/sample-events";
import { getCheckins, getQuarters, getStandings, currentQuarter } from "@/lib/points-data";
import { isQuarter } from "@/lib/quarters";
import { committeeOf, getCommittees } from "@/lib/rsvp-data";
import { getGuestBrothers, getGuestCheckin, guestCheckins } from "@/lib/guest";
import { sampleStandings } from "@/lib/sample-points";
import { db } from "@/lib/supabase";
import { clockTime, dayLabel } from "@/lib/time";
import { canRunCheckins, getViewer, type Viewer } from "@/lib/viewer";
import PageHeader from "../../page-header";
import { History, Leaderboard, Progress, QuarterSwitcher, YourCommittees, type MyCommittee } from "../../points-view";
import Tabs from "../../tabs";
import { PageSuspense } from "../../spinner";
import { ChevronRight } from "../../icons";
import { errorBox, panel, sectionTitle } from "../../ui";

// Tabs for your points (Progress, Leaderboard, Your points), and under
// whichever is open: your committees, and for the board or a committee lead
// their tools (brothers' points, the quarter's check-ins). Running a check-in
// is on the Check-in tab. /points?q=2026-autumn shows an earlier quarter; ?tab=… opens a tab.
export default function PointsPage({ searchParams }: PageProps<"/points">) {
  return (
    <PageSuspense label="Loading your points">
      <PointsContent searchParams={searchParams} />
    </PageSuspense>
  );
}

// The committees you're on, each with its next meeting on the calendar.
async function myCommittees(viewer: Viewer, now: Date): Promise<MyCommittee[]> {
  const [{ committees }, events] = await Promise.all([getCommittees(viewer, now), eventsFor(viewer, now)]);
  return committees
    .filter((c) => c.mine)
    .map((c) => {
      const e = events.find((ev) => notOver(ev, now) && committeeOf(ev.title, committees)?.id === c.id);
      return {
        id: c.id,
        name: c.name,
        next: e ? { day: e.day, label: `${dayLabel(e.day, now)}${e.allDay ? "" : `, ${clockTime(new Date(e.start))}`}` } : null,
      };
    });
}

// One of the board's (or a lead's) tools under "For Board": a row that opens its page.
function ToolRow({ href, label, count }: { href: string; label: string; count?: number }) {
  return (
    <li>
      <Link href={href} className="flex h-14 items-center gap-3 px-4 font-semibold transition active:opacity-70">
        <span className="flex-1">{label}</span>
        {count !== undefined && <span className="font-normal tabular-nums text-muted">{count}</span>}
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
      </Link>
    </li>
  );
}

async function PointsContent({ searchParams }: Pick<PageProps<"/points">, "searchParams">) {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const now = new Date();
  const { q, tab } = await searchParams;
  const openTab = typeof tab === "string" ? tab : undefined;

  // Guests get a made-up quarter and the board's tools, so they see what the board sees.
  if (viewer.role === "guest") {
    const [quarter, { data }, committees, { people }, run, checkins] = await Promise.all([
      currentQuarter(),
      db().from("guest_checkins").select("created_at").eq("user_id", viewer.userId).maybeSingle(),
      myCommittees(viewer, now),
      getGuestBrothers(viewer.userId),
      getGuestCheckin(now.getTime()),
      guestCheckins(now),
    ]);
    const s = sampleStandings(!!data, (data?.created_at as string | undefined) ?? null, {
      event: run ?? undefined,
      totals: Object.fromEntries(people.map((p) => [p.id, p.total])),
      name: viewer.name || "You",
    });
    return (
      <>
        <PageHeader title="Points">
          <QuarterSwitcher quarter={quarter} quarters={[quarter]} />
        </PageHeader>
        <Tabs
          key={openTab} // a link to another tab (like a points notification) opens it
          label="Points"
          initial={openTab}
          tabs={[
            { key: "progress", label: "Progress", content: <Progress tally={s.mine!} isCurrent /> },
            { key: "leaderboard", label: "Leaderboard", content: <Leaderboard leaders={s.leaders} myRank={s.myRank} /> },
            { key: "yours", label: "Your points", content: <History items={s.history} now={now} empty="Nothing yet." /> },
          ]}
        />
        <YourCommittees committees={committees} />
        <BoardTools checkins={checkins.length} isBoard />
      </>
    );
  }

  const [quarters, thisQuarter] = await Promise.all([getQuarters(), currentQuarter()]);
  const quarter = isQuarter(q) && quarters.includes(q) ? q : thisQuarter;
  const isCurrent = quarter === thisQuarter;
  const runsCheckins = canRunCheckins(viewer);
  const isBoard = viewer.role === "board";
  const [s, checkins, committees] = await Promise.all([
    getStandings(quarter, viewer.memberId),
    runsCheckins ? getCheckins(quarter, viewer.role === "lead" ? viewer.memberId : null) : Promise.resolve([]),
    myCommittees(viewer, now),
  ]);

  return (
    <>
      <PageHeader title="Points">
        <QuarterSwitcher quarter={quarter} quarters={quarters} />
      </PageHeader>
      {s.failed && (
        <p role="alert" className={`mt-4 ${errorBox}`}>
          Points couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      <Tabs
        key={openTab}
        label="Points"
        initial={openTab}
        tabs={[
          {
            key: "progress",
            label: "Progress",
            content: (
              s.mine && <Progress tally={s.mine} isCurrent={isCurrent} inactive={s.inactive} pledge={s.pledge} />
            ),
          },
          {
            key: "leaderboard",
            label: "Leaderboard",
            content: <Leaderboard leaders={s.leaders} myRank={s.myRank} linkQuarter={isBoard ? quarter : null} />,
          },
          ...(s.mine
            ? [
                {
                  key: "yours",
                  label: "Your points",
                  content: <History items={s.history} now={now} empty={isCurrent ? "Nothing yet." : "No points this quarter."} />,
                },
              ]
            : []),
        ]}
      />
      {/* Under whichever tab is open. */}
      {isCurrent && <YourCommittees committees={committees} />}
      {runsCheckins && <BoardTools checkins={checkins.length} isBoard={isBoard} quarter={isCurrent ? null : quarter} />}
    </>
  );
}

/** "For Board" (or committee leads). `quarter`: an earlier quarter being looked at. */
function BoardTools({ checkins, isBoard, quarter = null }: { checkins: number; isBoard: boolean; quarter?: string | null }) {
  return (
    <section className="mt-6">
      <h2 className={sectionTitle}>{isBoard ? "For Board" : "For committee leads"}</h2>
      <ul className={`${panel} mt-3 divide-y divide-line`}>
        {isBoard && !quarter && <ToolRow href="/points/manage" label="Brothers' points and dues" />}
        {isBoard && !quarter && <ToolRow href="/points/pledges" label="Pledges' points and dues" />}
        <ToolRow
          href={`/points/checkins${quarter ? `?q=${quarter}` : ""}`}
          label={`Check-ins ${quarter ? "that" : "this"} quarter`}
          count={checkins}
        />
      </ul>
    </section>
  );
}
