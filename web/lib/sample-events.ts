import "server-only";
import type { CalendarItem } from "./calendar-feed";
import { getGoogleEvents } from "./gcal";
import { quarterOf } from "./quarters";
import { db } from "./supabase";
import { dayKey } from "./time";
import type { Viewer } from "./viewer";

// Made-up events for guests, in place of the chapter's real calendar, around
// today: chapter meetings on Sundays, each of this quarter's committees once a
// week (so joining a committee shows its meetings), and a few one-offs.

const DAY = 24 * 60 * 60 * 1000;

// A time in Chicago on a given day, as a Date.
function chicago(day: string, hour: number, minute = 0): Date {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, hour, minute);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const shown = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess + (guess - shown));
}

// The day `n` days from `day` (YYYY-MM-DD), at noon so time changes can't skip one.
const plusDays = (day: string, n: number) => dayKey(new Date(chicago(day, 12).getTime() + n * DAY));
const weekday = (day: string) => chicago(day, 12).getUTCDay(); // 0 = Sunday

type Plan = { title: string; day: string; start: [number, number]; hours: number; location: string; details?: string };

function item({ title, day, start, hours, location, details }: Plan): CalendarItem {
  const begins = chicago(day, start[0], start[1]);
  const id = `sample-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${day}`;
  return {
    key: id,
    id,
    source: "google",
    title,
    start: begins.toISOString(),
    end: new Date(begins.getTime() + hours * 60 * 60 * 1000).toISOString(),
    day,
    allDay: false,
    location,
    details: details ?? null,
  };
}

/** Guests' events, from about five weeks back to eight weeks ahead, soonest first. */
export async function sampleEvents(now = new Date()): Promise<CalendarItem[]> {
  const { data, error } = await db().from("committees").select("name").eq("quarter", quarterOf(now)).order("name");
  if (error) console.error("Loading committees for guests' events failed:", error.message);
  const committees = (data ?? []).map((c) => c.name as string);

  const today = dayKey(now);
  const events: CalendarItem[] = [];
  for (let n = -35; n <= 56; n++) {
    const day = plusDays(today, n);
    const wd = weekday(day);
    if (wd === 0) {
      events.push(item({ title: "Chapter Meeting", day, start: [19, 0], hours: 1, location: "Saieh Hall 021" }));
    }
    // Committees meet Monday to Thursday, spread across the week.
    committees.forEach((name, i) => {
      if (wd === 1 + (i % 4)) {
        const title = /committee/i.test(name) ? name : `${name} Committee`;
        events.push(item({ title, day, start: [18, 0], hours: 1, location: "Harper Memorial Library 140" }));
      }
    });
  }
  const one = (title: string, offset: number, start: [number, number], hours: number, location: string, details?: string) =>
    events.push(item({ title, day: plusDays(today, offset), start, hours, location, details }));
  one("Study Night", 0, [20, 0], 2, "Regenstein Library, 3rd floor");
  one("Resume Workshop", 2, [18, 30], 1, "Career Advancement, Ida Noyes Hall", "Bring a printed copy of your resume.");
  one("Bowling Social", 5, [20, 0], 2, "Ida Noyes Hall");
  one("Food Bank Volunteering", 13, [10, 0], 3, "Greater Chicago Food Depository", "Carpools leave from the Reynolds Club at 9:30.");
  one("Coffee Chats", 20, [16, 0], 2, "Plein Air Cafe");
  one("Winter Formal", 26, [19, 0], 4, "The Promontory");
  one("Alumni Mixer", -12, [18, 0], 2, "Ida Noyes Hall");
  return events.sort((a, b) => a.start.localeCompare(b.start));
}

/** The calendar's events for the person looking: made-up ones for guests. */
export const eventsFor = (viewer: Pick<Viewer, "role">, now = new Date()) =>
  viewer.role === "guest" ? sampleEvents(now) : getGoogleEvents();
