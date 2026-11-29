import { splitList } from "./profile-fields";

// Filters for the People directory. Majors and interests are typed by hand, so
// "Econ", "economics" and "BA Economics" all count as Economics, and "tennis"
// and "Tennis" as the same interest.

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
export const interestKey = key;

export type Filterable = {
  major: string | null;
  minor?: string | null;
  year: string | null;
  interests?: string[];
};

export type Filters = { major: string; year: string; interest: string }; // keys; "" for any
export const NO_FILTERS: Filters = { major: "", year: "", interest: "" };

export const majorsOf = (p: Filterable) => new Set(splitList(p.major).map(subjectKey));
export const minorsOf = (p: Filterable) => new Set(splitList(p.minor).map(subjectKey));
const interestsOf = (p: Filterable) => new Set((p.interests ?? []).map(interestKey));

export function matches(p: Filterable, f: Filters): boolean {
  if (f.major && !majorsOf(p).has(f.major) && !minorsOf(p).has(f.major)) return false;
  if (f.year && p.year !== f.year) return false;
  if (f.interest && !interestsOf(p).has(f.interest)) return false;
  return true;
}

/** Does the search box text appear in their name, email, majors, minors, year or interests? */
export function searchHit(p: Filterable & { name: string; email: string }, q: string): boolean {
  if (!q) return true;
  const subjects = [...splitList(p.major), ...splitList(p.minor)];
  const haystack = [p.name, p.email, p.year ?? "", ...subjects, ...subjects.map(subjectName), ...(p.interests ?? [])];
  return haystack.some((s) => s.toLowerCase().includes(q));
}

export type FilterOption = { key: string; label: string; count: number };

/**
 * The choices for one filter, from the people shown: each with how many have it,
 * most common first (years in order). `keep` stays listed even at 0, so a
 * filter that's on still shows what it is.
 */
function optionsFrom(
  people: Filterable[],
  pick: (p: Filterable) => string[],
  keep: { key: string; label: string },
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
  if (keep.key && !counts.has(keep.key)) options.push({ ...keep, count: 0 });
  return options.sort((a, b) => (byLabel ? 0 : b.count - a.count) || a.label.localeCompare(b.label));
}

export function filterOptions(people: Filterable[], f: Filters) {
  return {
    major: optionsFrom(people, (p) => [...splitList(p.major), ...splitList(p.minor)].map(subjectName), {
      key: f.major,
      label: subjectName(f.major),
    }),
    year: optionsFrom(people, (p) => (p.year ? [p.year] : []), { key: f.year, label: f.year }, true).map((o) => ({
      ...o,
      label: `Class of ${o.label}`,
    })),
    interest: optionsFrom(people, (p) => (p.interests ?? []).map((s) => s.trim()), {
      key: f.interest,
      label: f.interest,
    }),
  };
}

/** People who haven't filled in a field that's being filtered on, so can't show up. */
export function missingFor(p: Filterable, f: Filters): boolean {
  return (
    (!!f.major && !p.major && !p.minor) ||
    (!!f.year && !p.year) ||
    (!!f.interest && (p.interests ?? []).length === 0)
  );
}

/** Filters from the page's address (?major=economics&year=2027&interest=tennis). */
export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const one = (v: string | string[] | undefined) => key(String(Array.isArray(v) ? v[0] : (v ?? ""))).slice(0, 60);
  const year = one(params.year);
  return { major: one(params.major), year: /^\d{4}$/.test(year) ? year : "", interest: one(params.interest) };
}
