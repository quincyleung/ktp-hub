// What kind of event something is, for the calendar's colors and the first
// guess at a check-in's requirement. Events come from the chapter's Google
// Calendar, so it's guessed from the name, checked in this order: "Algos
// Committee Social" is a social. When the name doesn't say, the board can add a
// line like "Type: social" to the event's description in Google Calendar.

export type EventType = "chapter" | "committee" | "rush" | "social" | "fundraising" | "other";

// What a "Type:" line can say: the legend's names, plus the points' names for two of them.
const TYPE_WORDS: Record<string, EventType> = {
  chapter: "chapter",
  committee: "committee",
  rush: "rush",
  membership: "rush",
  social: "social",
  fundraising: "fundraising",
  service: "fundraising",
  other: "other",
};

const TYPE_LINE = /^\s*type\s*:\s*([a-z]+)\s*\.?\s*$/i;
const typeIn = (line: string): EventType | null => {
  const word = TYPE_LINE.exec(line)?.[1].toLowerCase();
  return word ? (TYPE_WORDS[word] ?? null) : null;
};

/**
 * Reads a "Type: social" line in an event's description. Returns the type
 * (null if there's no such line) and the description without that line.
 */
export function readTypeLine(details: string | null): { type: EventType | null; details: string | null } {
  const lines = details?.split("\n") ?? [];
  const at = lines.findIndex((line) => typeIn(line) !== null);
  if (at < 0) return { type: null, details };
  const rest = lines
    .filter((_, i) => i !== at)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { type: typeIn(lines[at]), details: rest || null };
}

/** An event's type: the "Type:" line if it has one, or else from its name. */
export const typeOf = (event: { title: string; type?: EventType | null }): EventType =>
  event.type ?? eventType(event.title);

const RULES: [Exclude<EventType, "other">, RegExp][] = [
  ["chapter", /\bchapter\b/],
  // Flagship socials ("formal" covers semi-formal too).
  ["social", /social|formal|mixer|party|bonding|retreat|game night|banquet|big[\s/-]*little/],
  ["fundraising", /fundrais|philanthrop|charity|donat|bake sale|service|volunteer|color a smile/],
  // Fall rush: RSO fair, info sessions, the theme event, AHOT, interviews, delibs, bid night.
  ["rush", /rush|recruit|info session|coffee chat|interview|delib|bid night|rso fair|ahot|theme event/],
  // Outings: socials too, unless the name says rush or fundraising ("Rush Bowling").
  ["social", /potluck|skat(e|ing)|bowling|karaoke|movie night|picnic|\bhik(e|ing)\b/],
  ["committee", /committee/],
];

export function eventType(title: string): EventType {
  const t = title.toLowerCase();
  return RULES.find(([, re]) => re.test(t))?.[0] ?? "other";
}

// Colors live in globals.css (--ev-*), with lighter ones for dark mode.
// Whole class names, so Tailwind finds them.
export const EVENT_TYPES: { key: EventType; label: string; dot: string }[] = [
  { key: "chapter", label: "Chapter", dot: "bg-ev-chapter" },
  { key: "committee", label: "Committee", dot: "bg-ev-committee" },
  { key: "rush", label: "Rush", dot: "bg-ev-rush" },
  { key: "social", label: "Social", dot: "bg-ev-social" },
  { key: "fundraising", label: "Fundraising", dot: "bg-ev-fundraising" },
  { key: "other", label: "Other", dot: "bg-ev-other" },
];

export const typeColor = (type: EventType) => EVENT_TYPES.find((t) => t.key === type)!.dot;
