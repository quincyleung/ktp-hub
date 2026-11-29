import { splitList } from "./profile-fields";

// Filters for the People directory. Majors are typed by hand, so "Econ",
// "economics" and "BA Economics" all count as Economics.

const SUBJECTS: Record<string, string> = {
  cs: "Computer Science",
  "comp sci": "Computer Science",
  compsci: "Computer Science",
  econ: "Economics",
  "business econ": "Business Economics",
  stat: "Statistics",
  stats: "Statistics",
  math: "Mathematics",
  maths: "Mathematics",
  "applied math": "Applied Mathematics",
  ds: "Data Science",
  "cog sci": "Cognitive Science",
  cogsci: "Cognitive Science",
  "poli sci": "Political Science",
  polisci: "Political Science",
  bio: "Biological Sciences",
  biology: "Biological Sciences",
  "bio sci": "Biological Sciences",
  chem: "Chemistry",
  phys: "Physics",
  psych: "Psychology",
  phil: "Philosophy",
  philo: "Philosophy",
  ling: "Linguistics",
  pbpl: "Public Policy",
  "mol eng": "Molecular Engineering",
  pme: "Molecular Engineering",
  undecided: "Undeclared",
};

// "BA Economics", "MS in Computer Science", "Masters of Statistics"
const DEGREE = /^(?:b\.?\s?[as]\.?|m\.?\s?[as]\.?|ph\.?\s?d\.?|masters?|bachelors?)(?:\s+(?:in|of))?\s+/i;
const SMALL = new Set(["and", "of", "in", "the", "for"]);

/** One major or minor as a tidy name: "econ major" → "Economics", "computer science" → "Computer Science". */
export function subjectName(raw: string): string {
  const t = raw.trim().replace(/\s+/g, " ").replace(DEGREE, "").replace(/\s+(?:major|minor)$/i, "");
  const known = SUBJECTS[t.toLowerCase()];
  if (known) return known;
  // Capitalize words typed all in lowercase; leave anything else as typed (like "ECE").
  return t
    .split(" ")
    .map((w, i) => (w !== w.toLowerCase() ? w : i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export const subjectKey = (raw: string) => key(subjectName(raw));

export type Filterable = {
  major: string | null;
  minor?: string | null;
  year: string | null;
  interests?: string[];
  classes?: string[];
};

// Several majors match any of them (a minor counts); several years, any of them.
// A major and a year together must both match. Keys, not labels.
export type Filters = { majors: string[]; years: string[] };
export const NO_FILTERS: Filters = { majors: [], years: [] };

export const majorsOf = (p: Filterable) => new Set(splitList(p.major).map(subjectKey));
export const minorsOf = (p: Filterable) => new Set(splitList(p.minor).map(subjectKey));

export function matches(p: Filterable, f: Filters): boolean {
  if (f.majors.length > 0) {
    const mine = [...majorsOf(p), ...minorsOf(p)];
    if (!f.majors.some((m) => mine.includes(m))) return false;
  }
  if (f.years.length > 0 && !(p.year && f.years.includes(p.year))) return false;
  return true;
}

/** Does the search box text appear in their name, email, majors, minors, year, interests or classes? */
export function searchHit(p: Filterable & { name: string; email: string }, q: string): boolean {
  if (!q) return true;
  const subjects = [...splitList(p.major), ...splitList(p.minor)];
  const haystack = [
    p.name,
    p.email,
    p.year ?? "",
    ...subjects,
    ...subjects.map(subjectName),
    ...(p.interests ?? []),
    ...(p.classes ?? []),
  ];
  // Spaces don't matter, so "cmsc14100" finds "CMSC 14100".
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const qs = squash(q);
  return haystack.some((s) => s.toLowerCase().includes(q) || squash(s).includes(qs));
}

export type FilterOption = { key: string; label: string; count: number };

/**
 * The choices for one filter, from the people shown: each with how many have it,
 * most common first (years in order). Picked ones stay listed even at 0, so a
 * filter that's on can still be turned off.
 */
function optionsFrom(
  people: Filterable[],
  pick: (p: Filterable) => string[],
  keep: { key: string; label: string }[],
  byLabel = false,
): FilterOption[] {
  const counts = new Map<string, { count: number; labels: Map<string, number> }>();
  for (const p of people) {
    const seen = new Set<string>();
    for (const label of pick(p)) {
      const k = key(label);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const entry = counts.get(k) ?? { count: 0, labels: new Map() };
      entry.count++;
      entry.labels.set(label, (entry.labels.get(label) ?? 0) + 1);
      counts.set(k, entry);
    }
  }
  const options = [...counts].map(([k, { count, labels }]) => ({
    key: k,
    // The way most people wrote it.
    label: [...labels].sort((a, b) => b[1] - a[1])[0][0],
    count,
  }));
  for (const k of keep) if (!counts.has(k.key)) options.push({ ...k, count: 0 });
  return options.sort((a, b) => (byLabel ? 0 : b.count - a.count) || a.label.localeCompare(b.label));
}

export function filterOptions(people: Filterable[], f: Filters) {
  return {
    major: optionsFrom(
      people,
      (p) => [...splitList(p.major), ...splitList(p.minor)].map(subjectName),
      f.majors.map((k) => ({ key: k, label: subjectName(k) })),
    ),
    year: optionsFrom(
      people,
      (p) => (p.year ? [p.year] : []),
      f.years.map((y) => ({ key: y, label: y })),
      true,
    ),
  };
}

/** Filters from the page's address (?major=economics&major=statistics&year=2027). */
export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const all = (v: string | string[] | undefined) =>
    [...new Set((Array.isArray(v) ? v : v ? [v] : []).map((s) => key(s).slice(0, 60)).filter(Boolean))].slice(0, 20);
  return { majors: all(params.major), years: all(params.year).filter((y) => /^\d{4}$/.test(y)) };
}
