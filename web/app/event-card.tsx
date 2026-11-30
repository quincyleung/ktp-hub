import Link from "next/link";
import type { CalendarItem } from "@/lib/calendar-feed";
import { eventType, typeColor } from "@/lib/event-types";
import { mapsUrl } from "@/lib/chapter";
import { clockTime, dayBadge, dayKey, daysAway } from "@/lib/time";
import { CheckIcon, ChevronRight } from "./icons";
import Linkified from "./linkified";
import RsvpBox from "./rsvp-box";
import { tappable } from "./ui";

// One event in a list. Board posts open their own page; Google Calendar
// events expand in place, with Going / Can't go, who's going, and the details.
export default function EventCard({
  item,
  now,
  showDate = true,
  isGuest = false,
}: {
  item: CalendarItem;
  now: Date;
  showDate?: boolean;
  isGuest?: boolean;
}) {
  const { rsvp, committee } = item;
  const time = item.allDay ? "All day" : clockTime(new Date(item.start));
  const past = item.day < dayKey(now);
  const badge = dayBadge(item.day);
  // With the date square showing month and day, the line under the title
  // only needs the weekday and time.
  const when = showDate ? `${badge.weekday} · ${time}` : time;
  const away = daysAway(item.day, now);

  const summary = (
    <>
      {/* A stripe down the left in the color for its kind of event (see the calendar's key). */}
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${typeColor(eventType(item.title))}`} />
      {showDate && (
        <div className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-tile text-accent shadow-[0_1px_2px_rgb(0_0_0/0.06)]">
          <span className="text-[11px] font-bold uppercase tracking-wide">{badge.month}</span>
          {/* In dark mode the day is white, on a lighter gray than the card. */}
          <span className="text-xl font-bold leading-none dark:text-foreground">{badge.day}</span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug">{item.title}</h3>
          {showDate && (
            <span
              className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                away === "Today" ? "bg-navy text-white" : "bg-accent/10 text-accent"
              }`}
            >
              {away}
            </span>
          )}
        </div>
        <p className="text-[15px] text-muted">
          {when}
          {item.location && <> · {item.location}</>}
        </p>
        {(rsvp || committee?.mine) && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            {committee?.mine && (
              <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs font-bold text-accent">Your committee</span>
            )}
            {rsvp?.mine === true && (
              <span className="inline-flex items-center gap-1 text-accent">
                <CheckIcon className="h-4 w-4 [stroke-width:3]" /> You&apos;re going
              </span>
            )}
            {rsvp?.mine === false && <span className="text-muted">You can&apos;t go</span>}
            {rsvp && rsvp.mine === null && <span className="text-accent">RSVP</span>}
            {rsvp && rsvp.going > 0 && <span className="font-normal text-muted">{rsvp.going} going</span>}
          </p>
        )}
      </div>
    </>
  );
  const box = `relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card p-4 ${past ? "opacity-60" : ""}`;

  if (item.postId) {
    return (
      <Link href={`/posts/${item.postId}`} className={`${box} ${tappable} flex items-center gap-3`}>
        {summary}
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
      </Link>
    );
  }

  if (!item.details && !item.location && !rsvp && !committee) {
    return <div className={`${box} flex items-center gap-3`}>{summary}</div>;
  }

  return (
    <details className={`${box} group`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronRight className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-90" />
      </summary>
      <div className="mt-3 space-y-3 border-t border-line pt-3 text-[15px]">
        {rsvp && <RsvpBox eventId={item.id} rsvp={rsvp} isGuest={isGuest} />}
        {committee && (
          <p>
            <Link href="/committees" className="font-semibold text-accent underline underline-offset-2">
              {committee.name}
            </Link>{" "}
            <span className="text-muted">
              · {committee.members} {committee.members === 1 ? "member" : "members"}
              {committee.mine ? " · you're on it" : ""}
            </span>
          </p>
        )}
        {item.details && (
          <p className="whitespace-pre-line break-words">
            <Linkified text={item.details} />
          </p>
        )}
        {item.location && (
          <a
            href={mapsUrl(item.location)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-semibold text-accent underline underline-offset-2"
          >
            Open {item.location} in Maps
          </a>
        )}
        <p className="text-sm text-muted">From the KTP Google Calendar</p>
      </div>
    </details>
  );
}
