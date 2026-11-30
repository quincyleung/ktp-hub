"use client";

import { useMemo, useState } from "react";
import { notOver, type CalendarItem } from "@/lib/calendar-feed";
import { EVENT_TYPES, eventType, typeColor } from "@/lib/event-types";
import { dayKey, longDay } from "@/lib/time";
import EventCard from "./event-card";
import { ChevronLeft, ChevronRight } from "./icons";
import { sectionTitle } from "./ui";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_MS = 24 * 60 * 60 * 1000;

/** The 7 days (Sunday to Saturday) of the week that `day` is in, as YYYY-MM-DD. */
function weekOf(day: string): string[] {
  const [y, m, d] = day.split("-").map(Number);
  const date = Date.UTC(y, m - 1, d);
  const sunday = date - new Date(date).getUTCDay() * DAY_MS;
  return Array.from({ length: 7 }, (_, i) => new Date(sunday + i * DAY_MS).toISOString().slice(0, 10));
}

/** "Nov 29" for a YYYY-MM-DD day. */
const shortDay = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1].slice(0, 3)} ${Number(day.slice(8))}`;

// A month grid with a dot on days that have events. Below it: what's still
// coming up in the week of the next event (past events are left out), or just
// one day once it's tapped (or opened from a reminder).
export default function CalendarView({
  items,
  nowIso,
  initialDay = null,
  isGuest = false,
}: {
  items: CalendarItem[];
  nowIso: string;
  initialDay?: string | null;
  isGuest?: boolean;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const today = dayKey(now);

  // The calendar opens on the week of the next event that isn't over yet.
  const upcoming = useMemo(() => items.filter((item) => notOver(item, now)), [items, now]);
  const focusDay = upcoming[0]?.day ?? today;
  const week = useMemo(() => weekOf(focusDay), [focusDay]);
  const [fy, fm] = focusDay.split("-").map(Number);

  const [iy, im] = (initialDay ?? focusDay).split("-").map(Number);
  const [month, setMonth] = useState({ y: iy, m: im - 1 });
  const [selected, setSelected] = useState<string | null>(initialDay);

  const byDay = useMemo(() => groupByDay(items), [items]);
  const upcomingByDay = useMemo(() => groupByDay(upcoming), [upcoming]);

  const firstWeekday = new Date(Date.UTC(month.y, month.m, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const prefix = `${month.y}-${pad(month.m + 1)}-`;
  const isFocusMonth = month.y === fy && month.m === fm - 1;

  // "week": what's coming up in the next event's week. "day": one tapped day.
  // "pick": another month, nothing tapped yet.
  const mode = selected ? "day" : week.some((d) => d.startsWith(prefix)) ? "week" : "pick";
  const listDays = mode === "day" ? [selected!] : mode === "week" ? week.filter((d) => upcomingByDay.has(d)) : [];
  const weekTitle =
    upcoming.length === 0
      ? "Coming up"
      : week.includes(today)
        ? "This week"
        : week[0] === weekOf(new Date(Date.parse(today) + 7 * DAY_MS).toISOString().slice(0, 10))[0]
          ? "Next week"
          : `Week of ${shortDay(week[0])}`;

  function goToUpcoming() {
    setSelected(null);
    setMonth({ y: fy, m: fm - 1 });
  }

  function go(delta: number) {
    setSelected(null);
    setMonth(({ y, m }) => {
      const d = new Date(Date.UTC(y, m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });
  }

  return (
    <div className="mt-4">
      <div className="rounded-2xl border border-line bg-surface shadow-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous month"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-accent"
          >
            <ChevronLeft />
          </button>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight" aria-live="polite">
              {MONTHS[month.m]} {month.y}
            </h2>
            {!isFocusMonth && (
              <button
                type="button"
                onClick={goToUpcoming}
                className="rounded-full bg-accent/10 px-3 py-0.5 text-sm font-semibold text-accent"
              >
                Upcoming
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next month"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-accent"
          >
            <ChevronRight />
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-xs font-bold text-muted" aria-hidden="true">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="py-1">
              {w}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {Array.from({ length: firstWeekday }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = `${prefix}${pad(i + 1)}`;
            const events = byDay.get(day) ?? [];
            const count = events.length;
            // One dot per kind of event that day, in its color (up to 3).
            const types = [...new Set(events.map((e) => eventType(e.title)))].slice(0, 3);
            const isSelected = selected === day;
            const isToday = day === today;
            return (
              <div key={day}>
                <button
                  type="button"
                  onClick={() => setSelected(isSelected ? null : day)}
                  aria-pressed={isSelected}
                  aria-label={`${longDay(day)}${count ? `, ${count} event${count > 1 ? "s" : ""}` : ""}`}
                  className={`mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-full text-[15px] transition-colors ${
                    isSelected
                      ? "bg-navy font-bold text-white"
                      : isToday
                        ? "font-bold text-accent ring-2 ring-accent"
                        : ""
                  }`}
                >
                  {i + 1}
                  <span className="mt-0.5 flex h-1.5 gap-0.5">
                    {types.map((t) => (
                      <span key={t} className={`h-1.5 w-1.5 rounded-full ${isSelected ? "bg-white" : typeColor(t)}`} />
                    ))}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        {/* What the colors mean. */}
        <ul className="mt-3 flex flex-wrap justify-center gap-x-3.5 gap-y-1 border-t border-line pt-3 text-[13px] text-muted">
          {EVENT_TYPES.filter((t) => t.key !== "other").map((t) => (
            <li key={t.key} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${t.dot}`} />
              {t.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6">
        {mode === "pick" ? (
          <p className="text-muted">Tap a date to see what&apos;s on.</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className={sectionTitle}>
                {mode === "week" ? weekTitle : selected === today ? `Today · ${longDay(today)}` : longDay(selected!)}
              </h2>
              {mode === "day" && (
                <button type="button" onClick={goToUpcoming} className="shrink-0 text-[15px] font-semibold text-accent">
                  Upcoming
                </button>
              )}
            </div>
            {listDays.length === 0 ? (
              <p className="mt-2 text-muted">
                {mode === "week" ? "Nothing coming up on the calendar." : "Nothing on this day."}
              </p>
            ) : (
              <div key={mode === "day" ? selected : "week"} className="mt-3 animate-fade-in space-y-5 motion-reduce:animate-none">
                {listDays.map((day) => (
                  <section key={day}>
                    {/* In the week view, each day gets a small label. */}
                    {mode === "week" && (
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">
                        {day === today ? "Today · " : ""}
                        {longDay(day)}
                      </h3>
                    )}
                    <ul className="space-y-2">
                      {((mode === "week" ? upcomingByDay : byDay).get(day) ?? []).map((item) => (
                        <li key={item.key}>
                          <EventCard item={item} now={now} showDate={false} isGuest={isGuest} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function groupByDay(items: CalendarItem[]) {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const list = map.get(item.day) ?? [];
    list.push(item);
    map.set(item.day, list);
  }
  return map;
}
