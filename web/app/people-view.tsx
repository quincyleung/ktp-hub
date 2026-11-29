"use client";

import Link from "next/link";
import { useState } from "react";
import {
  filterOptions,
  majorsOf,
  matches,
  minorsOf,
  missingFor,
  NO_FILTERS,
  searchHit,
  subjectName,
  type FilterOption,
  type Filters,
} from "@/lib/directory";
import type { DirectoryPerson } from "@/lib/people";
import type { MemberType } from "@/lib/roles";
import Avatar from "./avatar";
import { ChevronDown, ChevronRight, SearchIcon, XIcon } from "./icons";
import { chip } from "./ui";

const GROUPS: { key: string; label: string; noun: string; includes: MemberType[] }[] = [
  { key: "brothers", label: "Brothers", noun: "brothers", includes: ["brother", "board"] },
  { key: "board", label: "E-Board", noun: "e-board members", includes: ["board"] },
  { key: "alumni", label: "Alumni", noun: "alumni", includes: ["alumni"] },
  { key: "pledges", label: "Pledges", noun: "pledges", includes: ["pledge"] },
];

/** Keeps the filters in the address, so Back and shared links keep them. */
function saveToUrl(f: Filters) {
  const url = new URL(window.location.href);
  for (const k of ["major", "year", "interest"] as const) {
    if (f[k]) url.searchParams.set(k, f[k]);
    else url.searchParams.delete(k);
  }
  window.history.replaceState(null, "", url);
}

/** A chip that opens the phone's own picker: "Major ▾", or the choice once picked. */
function FilterChip({
  label,
  any,
  value,
  options,
  onChange,
}: {
  label: string;
  any: string;
  value: string;
  options: FilterOption[];
  onChange: (key: string) => void;
}) {
  const picked = options.find((o) => o.key === value);
  return (
    <span className={`${chip(!!value)} relative gap-1 pr-3`}>
      <span className="max-w-44 truncate">{picked ? picked.label : label}</span>
      <ChevronDown className="h-4 w-4 shrink-0" />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
      >
        <option value="">{any}</option>
        {options.length === 0 && (
          <option value="" disabled>
            Nobody has added one yet
          </option>
        )}
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label} ({o.count})
          </option>
        ))}
      </select>
    </span>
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

  const inGroup = people.filter((p) => group.includes.includes(p.type));
  const q = query.trim().toLowerCase();
  const filtering = !!(filters.major || filters.year || filters.interest);
  const shown = inGroup.filter((p) => matches(p, filters) && searchHit(p, q));
  const options = filterOptions(inGroup, filters);
  const missing = filtering ? inGroup.filter((p) => missingFor(p, filters)).length : 0;

  function setFilter(k: keyof Filters, value: string) {
    const next = { ...filters, [k]: value };
    setFilters(next);
    saveToUrl(next);
  }
  function clearFilters() {
    setFilters(NO_FILTERS);
    saveToUrl(NO_FILTERS);
  }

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

      <label className="relative mt-3 block">
        <span className="sr-only">Search</span>
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search names, majors, interests"
          className="block h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:bg-background"
        />
      </label>

      <div
        role="group"
        aria-label="Filters"
        className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {filtering && (
          <button type="button" onClick={clearFilters} className={`${chip(false)} gap-1 px-3`}>
            <XIcon className="h-4 w-4" />
            Clear
          </button>
        )}
        <FilterChip
          label="Major"
          any="Any major"
          value={filters.major}
          options={options.major}
          onChange={(v) => setFilter("major", v)}
        />
        <FilterChip
          label="Year"
          any="Any year"
          value={filters.year}
          options={options.year}
          onChange={(v) => setFilter("year", v)}
        />
        <FilterChip
          label="Interest"
          any="Any interest"
          value={filters.interest}
          options={options.interest}
          onChange={(v) => setFilter("interest", v)}
        />
      </div>

      {(filtering || q) && (
        <p className="mt-2 text-[15px] text-muted" aria-live="polite">
          {shown.length} of {inGroup.length} {group.noun}
          {missing > 0 && <> · {missing} haven&apos;t filled in their profile yet, so they can&apos;t show up</>}
        </p>
      )}

      {shown.length === 0 ? (
        <div className="mt-6 text-muted">
          <p>
            {filtering
              ? `No ${group.noun} match ${q ? "this search and these filters" : "these filters"}.`
              : q
                ? `No ${group.noun} match "${query}".`
                : `No ${group.noun} yet.`}
          </p>
          {!q && !filtering && isBoard && (group.key === "alumni" || group.key === "pledges") && (
            <p className="mt-2 text-[15px]">
              To add them, set Status to {group.key === "alumni" ? "Alumni" : "Pledge"} in the roster
              sheet and run the roster import again.
            </p>
          )}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {shown.map((p) => {
            // Filtering by a subject they minor in: say so, or the match looks wrong.
            const viaMinor = !!filters.major && !majorsOf(p).has(filters.major) && minorsOf(p).has(filters.major);
            return (
              <li key={p.id}>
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
                    {viaMinor && (
                      <span className="block truncate text-[15px] text-muted">
                        Minor in {options.major.find((o) => o.key === filters.major)?.label ?? subjectName(filters.major)}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
