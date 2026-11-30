"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { eventType, type EventType } from "@/lib/event-types";
import { CHECKIN_CATEGORIES, requirement, type Category } from "@/lib/points";
import { startCheckin } from "./points-actions";
import { Spinner } from "./spinner";
import { errorBox, field, primaryButton } from "./ui";

export type TodayEvent = { key: string; title: string; day: string; time: string };

const LENGTHS = [
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 120, label: "2 hours" },
  { minutes: 180, label: "3 hours" },
];

// A good first guess at the kind of event, from its name (the same rules as
// the calendar's colors). Easy to change.
const FOR_TYPE: Record<EventType, Category> = {
  chapter: "chapter",
  committee: "committee",
  rush: "membership",
  social: "social",
  fundraising: "service",
  other: "chapter",
};
const guessCategory = (title: string): Category => FOR_TYPE[eventType(title)];

// Board and committee leads: pick a day (today, or ahead) and its event (or
// name one), what kind it is and what it's worth, then show the code. One set
// up ahead opens 30 minutes before its event (see startCheckin).
export default function StartCheckin({
  events,
  isLead,
  today,
  lastDay,
}: {
  events: TodayEvent[]; // today's and the coming days'
  isLead: boolean;
  today: string;
  lastDay: string;
}) {
  const router = useRouter();
  const [day, setDay] = useState(today);
  const onDay = events.filter((e) => e.day === day);
  const todays = events.filter((e) => e.day === today);
  const [choice, setChoice] = useState<string>(todays[0]?.key ?? "other");
  const [title, setTitle] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [time, setTime] = useState("18:00");
  const first = isLead ? "committee" : todays[0] ? guessCategory(todays[0].title) : "chapter";
  const [category, setCategory] = useState<Category>(first);
  const [points, setPoints] = useState(requirement(first).perEvent);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pickDay(next: string) {
    if (!next) return;
    setDay(next);
    const firstThatDay = events.find((e) => e.day === next);
    if (firstThatDay) pickEvent(firstThatDay.key);
    else setChoice("other");
  }
  function pickEvent(key: string) {
    setChoice(key);
    const event = events.find((e) => e.key === key);
    if (event && !isLead) pickCategory(guessCategory(event.title));
  }
  function pickCategory(c: Category) {
    setCategory(c);
    setPoints(requirement(c).perEvent);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await startCheckin(
        choice === "other" ? { title, minutes, day, time, category, points } : { eventKey: choice, category, points },
      );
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
      <label className="block">
        <span className="font-semibold">Day</span>
        <input
          type="date"
          value={day}
          min={today}
          max={lastDay}
          required
          onChange={(e) => pickDay(e.target.value)}
          className={`mt-1 ${field}`}
        />
      </label>
      <fieldset>
        <legend className="font-semibold">Which event?</legend>
        <div className="mt-2 space-y-2">
          {onDay.map((ev) => (
            <label key={ev.key} className={option(choice === ev.key)}>
              <input
                type="radio"
                name="event"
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
          <label className={option(choice === "other")}>
            <input
              type="radio"
              name="event"
              checked={choice === "other"}
              onChange={() => setChoice("other")}
              className="h-5 w-5 shrink-0 accent-navy"
            />
            <span className="font-semibold">{onDay.length ? "Something else" : "Name the event"}</span>
          </label>
        </div>
        {onDay.length === 0 && (
          <p className="mt-2 text-[15px] text-muted">
            Nothing on the chapter calendar {day === today ? "today" : "that day"}.
          </p>
        )}
      </fieldset>

      {choice === "other" && (
        <div className="space-y-4">
          <label className="block">
            <span className="font-semibold">Event name</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={120}
              placeholder={isLead ? "e.g. Product committee" : "e.g. Chapter meeting"}
              className={`mt-1 ${field}`}
            />
          </label>
          {day !== today && (
            <label className="block">
              <span className="font-semibold">Starts at</span>
              <input
                type="time"
                value={time}
                required
                onChange={(e) => setTime(e.target.value)}
                className={`mt-1 ${field}`}
              />
            </label>
          )}
          <label className="block">
            <span className="font-semibold">Check-in stays open for</span>
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={`mt-1 ${field}`}>
              {LENGTHS.map((l) => (
                <option key={l.minutes} value={l.minutes}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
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
            max={30}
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
      <button type="submit" className={primaryButton} disabled={pending}>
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
