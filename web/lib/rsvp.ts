// RSVPs and committees: the shapes the server attaches to calendar events,
// and how a calendar event is matched to a committee. Shared with the browser.

// `reason`: why they can't go, in the Can't go list the board and committee leads see.
export type RsvpPerson = { id: string; name: string; imageUrl: string | null; reason?: string | null };

/** The longest "why I can't go". */
export const MAX_REASON = 200;

export type RsvpSummary = {
  going: number; // members going, plus you if you're a guest who said so
  mine: boolean | null; // true going, false can't go, null no answer yet
  myReason: string | null; // why you can't go, if you said
  goingPeople: RsvpPerson[]; // made-up brothers for guests (never real names)
  cantGo: RsvpPerson[] | null; // the board and committee leads only
};

export type CommitteeTag = { id: string; name: string; mine: boolean; members: number };

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** A name without the word "Committee": "Algos Committee" → "algos". */
export const committeeCore = (name: string) => words(name).replace(/ committee /g, " ").trim();

/** "Prof Dev Committee" → "Prof Dev", for suggesting committees from the calendar. */
export const withoutCommittee = (title: string) =>
  title.replace(/\bcommittee\b/gi, " ").replace(/\s+/g, " ").trim().replace(/^[-–:·|]+|[-–:·|]+$/g, "").trim();

/**
 * How well a calendar event's title matches a committee's names: 0 when it
 * isn't its meeting, otherwise the length of the name that matched (the
 * longest match wins, so "Technical Projects" beats "Projects"). A title
 * matches when it has the word "Committee" and one of the names, or is
 * exactly one of the names: "Prof Dev Committee", "Video Game Development".
 */
export function meetingMatch(title: string, names: string[]): number {
  const t = words(title);
  const hasWord = t.includes(" committee ");
  let best = 0;
  for (const name of names) {
    const core = committeeCore(name);
    if (!core) continue;
    if ((hasWord && t.includes(` ${core} `)) || t.trim() === core) best = Math.max(best, core.length);
  }
  return best;
}

/** Other names typed as "Prof Dev, PD" → ["Prof Dev", "PD"]. */
export const splitNames = (text: string) =>
  [...new Set(text.split(",").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean))];
