import Link from "next/link";
import { GOAL, requirement, type LeaderRow, type Tally } from "@/lib/points";
import type { CheckinSummary, HistoryItem } from "@/lib/points-data";
import { clockTime, timeAgo, timeOrDate } from "@/lib/time";
import Avatar from "./avatar";
import { CheckIcon, ChevronRight, PeopleIcon, TrophyIcon } from "./icons";
import EmptyState from "./empty-state";
export { default as QuarterSwitcher } from "./quarter-picker";
import { card, panel, secondaryButton, sectionTitle } from "./ui";

// The Points tab: your progress this quarter (a ring and each requirement, in
// one card), your committees, the leaderboard, and every check-in or entry
// that added up to your points.

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * One card: your total as a ring, how many to go, then a bar per requirement
 * (dues included). `name`: someone else's (the board looking). `inactive`: no
 * requirements that quarter, so just the total.
 */
// Pledges only pay dues: no 100 points, so just whether they've paid.
function PledgeProgress({ paid, name }: { paid: boolean; name?: string }) {
  return (
    <section className={`${card} mt-4`} aria-label={name ? `${name}'s dues` : "Your dues"}>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
            <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="9" className={paid ? "stroke-accent" : "stroke-line"} />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            {paid ? (
              <CheckIcon className="h-11 w-11 text-accent [stroke-width:3]" />
            ) : (
              <span className="text-[15px] font-semibold text-muted">Dues</span>
            )}
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xl font-bold leading-tight tracking-tight">{paid ? "Dues paid" : "Dues not paid yet"}</p>
          <p className="mt-1 text-[15px] text-muted">Pledges only need to pay dues</p>
        </div>
      </div>
    </section>
  );
}

export function Progress({
  tally,
  isCurrent,
  name,
  inactive = false,
  pledge = false,
}: {
  tally: Tally;
  isCurrent: boolean;
  name?: string;
  inactive?: boolean;
  pledge?: boolean;
}) {
  if (pledge) return <PledgeProgress paid={tally.duesPaid} name={name} />;
  const filled = inactive ? 0 : Math.min(tally.total, GOAL) / GOAL;
  return (
    <section className={`${card} mt-4`} aria-label={name ? `${name}'s points` : "Your points"}>
      <div className="flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="9" className="stroke-line" />
            {/* At 0, the round end would still draw a dot. */}
            {filled > 0 && (
              <circle
                cx="50"
                cy="50"
                r={RADIUS}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={`${filled * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                className="stroke-accent transition-[stroke-dasharray] duration-700"
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[30px] font-extrabold leading-none tracking-tight">{tally.total}</span>
            <span className="mt-1 text-[13px] font-semibold text-muted">{inactive ? "points" : `of ${GOAL}`}</span>
          </div>
        </div>
        <div className="min-w-0">
          {inactive ? (
            <>
              <p className="text-xl font-bold leading-tight tracking-tight">
                Inactive {isCurrent ? "this" : "that"} quarter
              </p>
              <p className="mt-1 text-[15px] text-muted">No requirements.</p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold leading-tight tracking-tight">
                {tally.toGo === 0 ? `${name ?? "You"} hit 100` : `${tally.toGo} to go`}
              </p>
              <p className="mt-1 text-[15px] text-muted">
                {isCurrent ? `${GOAL} points needed this quarter` : `${GOAL} points were needed`}
              </p>
            </>
          )}
        </div>
      </div>

      {!inactive && (
        <ul className="mt-6 space-y-4">
          {tally.rows.map((r) => {
            const bonusEarned = r.counted > r.required;
            return (
              <li key={r.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                    {r.met && <CheckIcon className="h-4 w-4 shrink-0 text-eyebrow [stroke-width:3]" />}
                    <span className="truncate">{r.label}</span>
                  </span>
                  <span className="shrink-0 text-[15px] tabular-nums text-muted">
                    {r.key === "dues" ? (
                      r.met ? "Paid" : "Not paid yet"
                    ) : (
                      <>
                        <span className="font-semibold text-foreground">{r.counted}</span> / {r.required}
                        {bonusEarned && <span className="font-semibold text-accent"> +{r.counted - r.required}</span>}
                      </>
                    )}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <div
                    // Green once it's met, like the site's green for done.
                    className={`h-full rounded-full ${r.met ? "bg-brand-green" : "bg-accent"}`}
                    style={{ width: `${Math.min(100, (r.counted / r.required) * 100)}%` }}
                  />
                </div>
                {r.bonus && r.met && !bonusEarned && <p className="mt-1 text-[13px] text-muted">{r.bonus}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function LeaderItem({ row, me, href }: { row: LeaderRow; me: boolean; href: string | null }) {
  const content = (
    <>
      <span
        className={`w-6 shrink-0 text-center font-bold tabular-nums ${row.rank <= 3 ? "text-accent" : "text-muted"}`}
      >
        {row.rank}
      </span>
      <Avatar name={row.name} imageUrl={row.imageUrl} size={36} />
      <span className="min-w-0 flex-1 truncate font-semibold">
        {row.name}
        {me && row.name !== "You" && <span className="font-normal text-muted"> (you)</span>}
      </span>
      <span className="shrink-0 font-bold tabular-nums">{row.total}</span>
    </>
  );
  const look = `flex items-center gap-3 rounded-xl px-2 py-2 ${me ? "bg-accent/10" : ""}`;
  return (
    <li>
      {href ? (
        // The board: tap a name to open that brother's points.
        <Link href={href} className={`${look} transition active:opacity-70`}>
          {content}
          <ChevronRight className="-ml-1 h-4 w-4 shrink-0 text-muted" />
        </Link>
      ) : (
        <div className={look}>{content}</div>
      )}
    </li>
  );
}

/** The top 10, plus your own place under it if you're not in it. */
export function Leaderboard({
  leaders,
  myRank,
  linkQuarter = null,
}: {
  leaders: LeaderRow[]; // the top 10
  myRank: LeaderRow | null;
  linkQuarter?: string | null; // the board: names open that brother's points for this quarter
}) {
  const hrefFor = (row: LeaderRow) =>
    linkQuarter && row.id !== myRank?.id ? `/points/${row.id}?q=${linkQuarter}` : null;
  if (leaders.length === 0) {
    return (
      <EmptyState icon={TrophyIcon} className="mt-4">
        No points yet this quarter.
      </EmptyState>
    );
  }
  const inTop = myRank && leaders.some((l) => l.id === myRank.id);
  return (
    <ol className={`${panel} mt-4 space-y-0.5 p-2`}>
      {leaders.map((row) => (
        <LeaderItem key={row.id} row={row} me={row.id === myRank?.id} href={hrefFor(row)} />
      ))}
      {myRank && !inTop && (
        <>
          <li aria-hidden="true" className="py-0.5 text-center text-muted">
            ⋯
          </li>
          <LeaderItem row={myRank} me href={null} />
        </>
      )}
    </ol>
  );
}

/** Every entry that added up to your points, newest first. */
export function History({ items, now, empty }: { items: HistoryItem[]; now: Date; empty: string }) {
  if (items.length === 0) {
    return (
      <EmptyState icon={TrophyIcon} className="mt-4">
        {empty}
      </EmptyState>
    );
  }
  return (
    <section className={`${panel} mt-4 px-4`} aria-label="Your points">
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{item.note || requirement(item.category).label}</span>
              <span className="block text-[15px] text-muted">
                {requirement(item.category).label} · {timeAgo(new Date(item.at), now)}
              </span>
            </span>
            <span
              className={`shrink-0 font-bold tabular-nums ${item.points > 0 ? "text-accent" : "text-red-600 dark:text-red-400"}`}
            >
              {item.points > 0 ? `+${item.points}` : item.points}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For the board and committee leads: this quarter's check-ins, in a card. */
export function CheckinList({ checkins, now }: { checkins: CheckinSummary[]; now: Date }) {
  if (checkins.length === 0) return null;
  return (
    <ul className={`${panel} mt-3 divide-y divide-line px-4`}>
      {checkins.map((c) => {
        const open = Date.parse(c.startsAt) <= now.getTime() && now.getTime() < Date.parse(c.endsAt);
        const ahead = now.getTime() < Date.parse(c.startsAt);
        return (
          <li key={c.id}>
            <Link href={`/checkin/${c.id}`} className="flex items-center gap-3 py-3 transition active:opacity-70">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold">{c.title}</span>
                  {open && (
                    <span className="shrink-0 rounded-full bg-navy px-2 py-0.5 text-[11px] font-bold text-white">
                      Open
                    </span>
                  )}
                </span>
                <span className="block text-[15px] text-muted">
                  {requirement(c.category).label} · {c.points} pts ·{" "}
                  {open
                    ? `until ${clockTime(new Date(c.endsAt))}`
                    : ahead
                      ? `opens ${timeOrDate(new Date(c.startsAt), now)}`
                      : timeAgo(new Date(c.startsAt), now)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] text-muted">
                {c.count} {c.count === 1 ? "brother" : "brothers"}
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}


export type MyCommittee = { id: string; name: string; next: { day: string; label: string } | null };

/** The committees you're on, each with its next meeting, then the full list. */
export function YourCommittees({ committees }: { committees: MyCommittee[] }) {
  return (
    <section className="mt-6">
      <h2 className={sectionTitle}>Your committees</h2>
      {committees.length === 0 ? (
        <EmptyState
          icon={PeopleIcon}
          action={
            <Link href="/committees" className={secondaryButton}>
              See all committees
            </Link>
          }
        >
          None yet.
        </EmptyState>
      ) : (
        <div className={`${card} mt-3`}>
          <ul className="divide-y divide-line">
            {committees.map((c) => (
              <li key={c.id} className="py-2.5 first:pt-0">
                <span className="block truncate font-semibold">{c.name}</span>
                {c.next && (
                  <span className="block text-[15px]">
                    <span className="text-muted">Next meeting: </span>
                    <Link href={`/calendar?day=${c.next.day}`} className="font-semibold text-accent underline underline-offset-2">
                      {c.next.label}
                    </Link>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Link href="/committees" className={secondaryButton}>
            See all committees
          </Link>
        </div>
      )}
    </section>
  );
}
