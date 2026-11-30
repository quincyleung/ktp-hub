// What kind of event something is, from its name, for the calendar's colors
// and the first guess at a check-in's requirement. Events come from the
// chapter's Google Calendar, so the name is all there is to go on. Checked in
// this order: "Algos Committee Social" is a social.

export type EventType = "chapter" | "committee" | "rush" | "social" | "fundraising" | "other";

const RULES: [Exclude<EventType, "other">, RegExp][] = [
  ["chapter", /\bchapter\b/],
  ["social", /social|formal|mixer|party|bonding|retreat|game night|banquet|big[\s/-]*little/],
  ["fundraising", /fundrais|philanthrop|charity|donat|bake sale|service|volunteer|color a smile/],
  // Fall rush: RSO fair, info sessions, the theme event, AHOT, interviews, delibs, bid night.
  ["rush", /rush|recruit|info session|coffee chat|interview|delib|bid night|rso fair|ahot|theme event/],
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
