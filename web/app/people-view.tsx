"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  filterOptions,
  majorsOf,
  matches,
  minorsOf,
  NO_FILTERS,
  searchHit,
  type FilterOption,
  type Filters,
} from "@/lib/directory";
import type { DirectoryPerson } from "@/lib/people";
import type { MemberType } from "@/lib/roles";
import Avatar from "./avatar";
import { CheckIcon, FilterIcon, SearchIcon } from "./icons";
import { card, chip } from "./ui";

const GROUPS: { key: string; label: string; noun: string; includes: MemberType[] }[] = [
  { key: "brothers", label: "Brothers", noun: "brothers", includes: ["brother", "board"] },
  { key: "board", label: "E-Board", noun: "e-board members", includes: ["board"] },
  { key: "alumni", label: "Alumni", noun: "alumni", includes: ["alumni"] },
  { key: "pledges", label: "Pledges", noun: "pledges", includes: ["pledge"] },
];

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** The letter someone's name is listed under (the list is A to Z by first name). */
function initialOf(name: string): string {
  const c = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

// A to Z down the right edge, like a phone's Contacts: tap a letter, or slide
// along them, to jump there. A letter nobody's under goes to the next one.
// Touch and mouse only (hidden from screen readers); search does the same job.
//
// It rests a little below the middle of the space between the top bar and
// the tab bar, but no lower than where the list starts (12rem under the top
// bar), so it barely rises as you scroll off the top. Sizes use svh, which
// doesn't change when Safari's toolbar hides, so it doesn't drift then.
// Where it was when your finger went down is kept for the whole press, so
// letters don't shift under your finger if it does move. The letter you're
// on shows big beside it.
const STRIP_HEIGHT = "min(27rem, calc(100svh - 15rem))";
const CENTERED = `(env(safe-area-inset-top) + 3.5rem + (100svh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 7.5rem - ${STRIP_HEIGHT}) / 2)`;
const STRIP_TOP = `min(calc(env(safe-area-inset-top) + 15.5rem), calc(${CENTERED} + 3rem))`;

function LetterIndex({ have, onPick }: { have: Set<string>; onPick: (letter: string) => void }) {
  const letters = have.has("#") ? [...ALPHABET, "#"] : ALPHABET;
  const pressed = useRef<DOMRect | null>(null);
  const last = useRef<string | null>(null);
  const [active, setActive] = useState<string | null>(null);

  function pickAt(y: number) {
    const box = pressed.current;
    if (!box) return;
    const i = Math.min(letters.length - 1, Math.max(0, Math.floor(((y - box.top) / box.height) * letters.length)));
    // The letter that has someone: this one, else the next, else the last before it.
    const target =
      letters.slice(i).find((l) => have.has(l)) ?? [...letters.slice(0, i)].reverse().find((l) => have.has(l));
    if (target && target !== last.current) {
      last.current = target;
      setActive(target);
      onPick(target);
    }
  }
  function end() {
    pressed.current = null;
    last.current = null;
    setActive(null);
  }

  return (
    <div className="pointer-events-none absolute inset-y-0 right-0 w-6">
      <div
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pressed.current = e.currentTarget.getBoundingClientRect();
          last.current = null;
          pickAt(e.clientY);
        }}
        onPointerMove={(e) => pressed.current && pickAt(e.clientY)}
        onPointerUp={end}
        onPointerCancel={end}
        style={{ top: STRIP_TOP, height: STRIP_HEIGHT }}
        className="pointer-events-auto sticky flex cursor-pointer touch-none select-none flex-col"
      >
        {letters.map((l) => (
          <span key={l} className="flex min-h-0 flex-1 items-center justify-center">
            <span
              className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px] font-bold leading-none transition-colors duration-100 ${
                l === active ? "bg-navy text-white" : have.has(l) ? "text-accent" : "text-muted/50"
              }`}
            >
              {l}
            </span>
          </span>
        ))}
        {active && (
          <span
            className="pointer-events-none absolute right-12 flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-2xl bg-navy font-display text-3xl font-semibold text-white shadow-lg"
            style={{ top: `${((letters.indexOf(active) + 0.5) / letters.length) * 100}%` }}
          >
            {active}
          </span>
        )}
      </div>
    </div>
  );
}

/** Keeps the filters in the address, so Back and shared links keep them. */
function saveToUrl(f: Filters) {
  const url = new URL(window.location.href);
  url.searchParams.delete("major");
  url.searchParams.delete("year");
  for (const m of f.majors) url.searchParams.append("major", m);
  for (const y of f.years) url.searchParams.append("year", y);
  window.history.replaceState(null, "", url);
}

/** One section of the filter panel: tap choices on and off. */
function Choices({
  title,
  options,
  picked,
  empty,
  onToggle,
}: {
  title: string;
  options: FilterOption[];
  picked: string[];
  empty: string;
  onToggle: (key: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{title}</legend>
      {options.length === 0 ? (
        <p className="mt-1 text-[15px] text-muted">{empty}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((o) => {
            const on = picked.includes(o.key);
            return (
              <button
                key={o.key}
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(o.key)}
                // Like the group tabs, but off-white when off so it stands out on the white panel.
                className={`inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-[15px] font-semibold transition-colors ${
                  on ? "border-navy bg-navy text-white" : "border-line bg-background text-foreground"
                }`}
              >
                {on && <CheckIcon className="h-4 w-4 shrink-0 [stroke-width:3]" />}
                <span className="truncate">{o.label}</span>
                <span className={`text-[13px] tabular-nums ${on ? "text-white/70" : "text-muted"}`}>{o.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

// The chapter directory: tabs for Brothers, E-Board, Alumni and Pledges, a
// search box, and filters by major, graduation year and interest. Tapping
// someone opens their profile.
export default function PeopleView({
  people,
  isBoard,
  myId,
  initialFilters = NO_FILTERS,
}: {
  people: DirectoryPerson[];
  isBoard: boolean;
  myId: string | null;
  initialFilters?: Filters;
}) {
  const [groupKey, setGroupKey] = useState("brothers");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const group = GROUPS.find((g) => g.key === groupKey) ?? GROUPS[0];

  const [panelOpen, setPanelOpen] = useState(false);
  const inGroup = people.filter((p) => group.includes.includes(p.type));
  const q = query.trim().toLowerCase();
  const picked = filters.majors.length + filters.years.length;
  const shown = inGroup.filter((p) => matches(p, filters) && searchHit(p, q));
  const options = filterOptions(inGroup, filters);
  const majorLabel = (k: string) => options.major.find((o) => o.key === k)?.label ?? k;

  // The first person under each letter, for the A to Z index.
  const firstUnder = new Map<string, string>();
  for (const p of shown) if (!firstUnder.has(initialOf(p.name))) firstUnder.set(initialOf(p.name), p.id);
  const showIndex = !q && shown.length >= 15;
  function jumpTo(letter: string) {
    const id = firstUnder.get(letter);
    if (id) document.getElementById(`person-${id}`)?.scrollIntoView({ block: "start" });
  }

  function change(next: Filters) {
    setFilters(next);
    saveToUrl(next);
  }
  const toggle = (list: string[], k: string) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);

  return (
    <div className="mt-4">
      <div
        role="tablist"
        aria-label="Groups"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            role="tab"
            aria-selected={g.key === groupKey}
            onClick={() => setGroupKey(g.key)}
            className={chip(g.key === groupKey)}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search</span>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search names or majors"
            className="block h-11 w-full rounded-xl border border-control bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:ring-[0.5px] focus:ring-accent"
          />
        </label>
        <button
          type="button"
          onClick={() => setPanelOpen(!panelOpen)}
          aria-expanded={panelOpen}
          aria-controls="people-filters"
          aria-label={picked ? `Filters, ${picked} on` : "Filters"}
          className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
            picked || panelOpen ? "border-navy bg-navy text-white" : "border-line bg-surface text-foreground"
          }`}
        >
          <FilterIcon className="h-5 w-5" />
          {picked > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-accent px-1 text-[11px] font-bold leading-none text-white">
              {picked}
            </span>
          )}
        </button>
      </div>

      {panelOpen && (
        <div id="people-filters" className={`${card} mt-3 space-y-5 p-4`}>
          <Choices
            title="Major"
            options={options.major}
            picked={filters.majors}
            empty="Nobody here has added a major yet."
            onToggle={(k) => change({ ...filters, majors: toggle(filters.majors, k) })}
          />
          <Choices
            title="Graduation year"
            options={options.year}
            picked={filters.years}
            empty="Nobody here has added a graduation year yet."
            onToggle={(k) => change({ ...filters, years: toggle(filters.years, k) })}
          />
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => change(NO_FILTERS)}
              disabled={!picked}
              className="h-10 font-semibold text-accent disabled:text-muted disabled:opacity-60"
            >
              Clear all
            </button>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="h-10 rounded-xl bg-navy px-5 font-semibold text-white transition active:opacity-80"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {(picked > 0 || q) && (
        <p className="mt-2 text-[15px] text-muted" aria-live="polite">
          {shown.length} of {inGroup.length} {group.noun}
          {picked > 0 && !panelOpen && (
            <>
              {" · "}
              <button type="button" onClick={() => change(NO_FILTERS)} className="font-semibold text-accent">
                Clear filters
              </button>
            </>
          )}
        </p>
      )}

      {shown.length === 0 ? (
        <div className="mt-6 text-muted">
          <p>
            {picked > 0
              ? `No ${group.noun} match ${q ? "this search and these filters" : "these filters"}.`
              : q
                ? `No ${group.noun} match "${query}".`
                : `No ${group.noun} yet.`}
          </p>
          {!q && !picked && isBoard && (group.key === "alumni" || group.key === "pledges") && (
            <p className="mt-2 text-[15px]">
              To add them, set Status to {group.key === "alumni" ? "Alumni" : "Pledge"} in the roster
              sheet and run the roster import again.
            </p>
          )}
        </div>
      ) : (
        <div className="relative mt-3">
          {showIndex && <LetterIndex have={new Set(firstUnder.keys())} onPick={jumpTo} />}
          <ul className={`divide-y divide-line ${showIndex ? "pr-7" : ""}`}>
            {shown.map((p) => {
              // Filtering by a subject they minor in: say so, or the match looks wrong.
              const mine = majorsOf(p);
              const viaMinor = filters.majors.some((m) => mine.has(m))
                ? []
                : filters.majors.filter((m) => minorsOf(p).has(m));
              return (
                <li key={p.id} id={`person-${p.id}`} className="scroll-mt-[calc(env(safe-area-inset-top)+4rem)]">
                  <Link href={`/people/${p.id}`} className="flex items-center gap-3 py-3 transition active:opacity-70">
                    <Avatar name={p.name} imageUrl={p.imageUrl} size={48} />
                    <span className="min-w-0 flex-1">
                      {p.pronouns && (
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-accent">
                          {p.pronouns}
                        </span>
                      )}
                      <span className="flex items-center gap-2">
                        <span className="truncate font-bold">{p.name}</span>
                        {p.type === "board" && (
                          <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-bold text-accent">
                            E-Board
                          </span>
                        )}
                        {p.id === myId && <span className="shrink-0 text-sm text-muted">(you)</span>}
                      </span>
                      {(p.major || p.year) && (
                        <span className="block truncate text-[15px] text-muted">
                          {[p.major, p.year].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      {viaMinor.length > 0 && (
                        <span className="block truncate text-[15px] text-muted">
                          Minor in {viaMinor.map(majorLabel).join(", ")}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
