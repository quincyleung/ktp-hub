"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { typeOf, type EventType } from "@/lib/event-types";
import { CHECKIN_CATEGORIES, requirement, type Category } from "@/lib/points";
import { startCheckin } from "./points-actions";
import { Spinner } from "./spinner";
import { errorBox, field, primaryButton } from "./ui";

export type CheckinEvent = {
  key: string;
  title: string;
  type?: EventType; // from a "Type:" line in its description, if it has one
  day: string; // "2026-12-03"
  when: string; // "Today", "Tomorrow" or "Thu, Dec 3"
  time: string; // "6:00 PM – 7:00 PM · Ida Noyes"
};

// A good first guess at the kind of event (the same as the calendar's colors:
// its "Type:" line, or else its name). Easy to change.
const FOR_TYPE: Record<EventType, Category> = {
  chapter: "chapter",
  committee: "committee",
  rush: "membership",
  social: "social",
  fundraising: "service",
  other: "chapter",
};
const guessCategory = (event: CheckinEvent): Category => FOR_TYPE[typeOf(event)];

// Board and committee leads: pick an event on the chapter calendar (the coming
// week's are listed; a later one by its day), what kind it is and what it's
// worth, then show the code. One set up ahead opens 30 minutes before its
// event (see startCheckin).
export default function StartCheckin({
  events,
  isLead,
  soonLast,
  laterFirst,
  lastDay,
}: {
  events: CheckinEvent[]; // soonest first
  isLead: boolean;
  soonLast: string; // the last day listed straight away
  laterFirst: string; // the first day "A later event" can pick
  lastDay: string; // the furthest it can pick
}) {
  const router = useRouter();
  const soon = events.filter((e) => e.day <= soonLast);
  const laterEvents = events.filter((e) => e.day > soonLast);
  const [later, setLater] = useState(false);
  const [laterDay, setLaterDay] = useState(laterEvents[0]?.day ?? laterFirst);
  const onLaterDay = laterEvents.filter((e) => e.day === laterDay);
  const [choice, setChoice] = useState<string | null>(soon[0]?.key ?? null);
  const first = isLead ? "committee" : soon[0] ? guessCategory(soon[0]) : "chapter";
  const [category, setCategory] = useState<Category>(first);
  const [points, setPoints] = useState(requirement(first).perEvent);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pickEvent(key: string | null) {
    setChoice(key);
    const event = events.find((e) => e.key === key);
    if (event && !isLead) pickCategory(guessCategory(event));
  }
  function pickSoon(key: string) {
    setLater(false);
    pickEvent(key);
  }
  function pickLaterDay(day: string) {
    if (!day) return;
    setLater(true);
    setLaterDay(day);
    pickEvent(laterEvents.find((e) => e.day === day)?.key ?? null);
  }
  function pickCategory(c: Category) {
    setCategory(c);
    setPoints(requirement(c).perEvent);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!choice) return;
    setError(null);
    startTransition(async () => {
      const r = await startCheckin({ eventKey: choice, category, points });
      if (r.ok) router.push(`/checkin/${r.id}`);
      else setError(r.error);
    });
  }

  const req = requirement(category);
  const option = (on: boolean) =>
    `flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 transition-colors ${
      on ? "border-accent bg-accent/5" : "border-line bg-surface"
    }`;

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-6">
      <fieldset>
        <legend className="font-semibold">Which event?</legend>
        <div className="mt-2 space-y-2">
          {soon.map((ev) => (
            <label key={ev.key} className={option(!later && choice === ev.key)}>
              <input
                type="radio"
                name="event"
                checked={!later && choice === ev.key}
                onChange={() => pickSoon(ev.key)}
                className="h-5 w-5 shrink-0 accent-navy"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{ev.title}</span>
                <span className="block text-[15px] text-muted">
                  {ev.when} · {ev.time}
                </span>
              </span>
            </label>
          ))}
          <label className={option(later)}>
            <input
              type="radio"
              name="event"
              checked={later}
              onChange={() => pickLaterDay(laterDay)}
              className="h-5 w-5 shrink-0 accent-navy"
            />
            <span className="font-semibold">A later event</span>
          </label>
        </div>
        {soon.length === 0 && <p className="mt-2 text-[15px] text-muted">Nothing on the chapter calendar this week.</p>}
      </fieldset>

      {later && (
        <div className="space-y-2">
          <label className="block">
            <span className="font-semibold">Day</span>
            <input
              type="date"
              value={laterDay}
              min={laterFirst}
              max={lastDay}
              required
              onChange={(e) => pickLaterDay(e.target.value)}
              className={`mt-1 ${field}`}
            />
          </label>
          {onLaterDay.length === 0 ? (
            <p className="text-[15px] text-muted">Nothing on the chapter calendar that day.</p>
          ) : (
            <div role="radiogroup" aria-label="Events that day" className="space-y-2 pt-1">
              {onLaterDay.map((ev) => (
                <label key={ev.key} className={option(choice === ev.key)}>
                  <input
                    type="radio"
                    name="later-event"
                    checked={choice === ev.key}
                    onChange={() => pickEvent(ev.key)}
                    className="h-5 w-5 shrink-0 accent-navy"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{ev.title}</span>
                    <span className="block text-[15px] text-muted">{ev.time}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-3">
        <label className="block min-w-0 flex-1">
          <span className="font-semibold">Counts toward</span>
          {isLead ? (
            <p className={`mt-1 ${field} flex items-center text-muted`}>Committee</p>
          ) : (
            <select
              value={category}
              onChange={(e) => pickCategory(e.target.value as Category)}
              className={`mt-1 ${field}`}
            >
              {CHECKIN_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="block w-24 shrink-0">
          <span className="font-semibold">Points</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={isLead ? req.max : 30}
            value={points}
            onChange={(e) => setPoints(Number(e.target.value))}
            className={`mt-1 ${field}`}
          />
        </label>
      </div>
      <p className="-mt-3 text-[15px] text-muted">
        {req.label} counts up to {req.max} points.
      </p>

      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <button type="submit" className={primaryButton} disabled={pending || !choice}>
        {pending ? (
          <>
            <Spinner /> Starting…
          </>
        ) : (
          "Show the code"
        )}
      </button>
    </form>
  );
}
