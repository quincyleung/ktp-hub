"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { GOAL, REQUIREMENTS, requirement, type Category } from "@/lib/points";
import type { BoardEntry, BrotherRow, HistoryItem, Source } from "@/lib/points-data";
import { timeAgo } from "@/lib/time";
import Avatar from "./avatar";
import { CheckIcon, ChevronRight, PeopleIcon, SearchIcon, TrophyIcon, XIcon } from "./icons";
import EmptyState from "./empty-state";
import InactivePill from "./inactive-pill";
import { addPoints, removePoints } from "./points-actions";
import { RemoveButton } from "./confirm-action";
import { Spinner } from "./spinner";
import { TabList } from "./tabs";
import { chip, errorBox, field, panel, primaryButton, sectionTitle, successBox } from "./ui";

const SOURCE: Record<Source, string> = {
  checkin: "Check-in",
  sheet: "From the sheet",
  dues: "Marked paid",
  board: "Added by the board",
};

/** Brothers' points, or Pledges' points (pledges only pay dues). */
export type Group = "brothers" | "pledges";
const WORDS: Record<Group, { one: string; many: string; title: string }> = {
  brothers: { one: "brother", many: "brothers", title: "Brothers" },
  pledges: { one: "pledge", many: "pledges", title: "Pledges" },
};

// Board, this quarter: three tabs. "Brothers" (or "Pledges") lists everyone's
// points (tap one to open their page); "Add points" gives the same points, or
// dues, to many at once; "Added" is what the board added this quarter, each
// with a Remove.
export function ManagePoints({
  group = "brothers",
  people,
  entries,
  myId,
  addFor,
  linkRows = true,
}: {
  group?: Group;
  people: BrotherRow[]; // just this group
  entries: BoardEntry[];
  myId: string | null;
  addFor: string | null; // opened from someone's page: start on Add points with them ticked
  linkRows?: boolean; // false for guests: the made-up brothers have no page of their own
}) {
  const [tab, setTab] = useState(addFor ? "add" : "list");
  const tabs = [
    { key: "list", label: WORDS[group].title },
    { key: "add", label: "Add points" },
    { key: "added", label: "Added" },
  ];
  return (
    <>
      <div className="mt-4">
        <TabList label={`${WORDS[group].title}' points`} tabs={tabs} value={tab} onChange={setTab} idPrefix="manage" look="bar" />
      </div>
      {/* All stay mounted, so a half-filled form survives switching tabs. */}
      <div role="tabpanel" id="manage-panel-list" aria-labelledby="manage-tab-list" hidden={tab !== "list"}>
        {group === "pledges" ? (
          <PledgesList people={people} linkRows={linkRows} />
        ) : (
          <BrothersList people={people} myId={myId} linkRows={linkRows} />
        )}
      </div>
      <div role="tabpanel" id="manage-panel-add" aria-labelledby="manage-tab-add" hidden={tab !== "add"}>
        <AddPoints group={group} people={people} initial={addFor} />
      </div>
      <div role="tabpanel" id="manage-panel-added" aria-labelledby="manage-tab-added" hidden={tab !== "added"}>
        <AddedList entries={entries} />
      </div>
    </>
  );
}

// The first three sort the active brothers; Inactive shows only the brothers
// marked inactive this quarter (A–Z).
type View = "name" | "most" | "fewest" | "inactive";
const VIEWS: [View, string][] = [
  ["name", "A–Z"],
  ["most", "Most points"],
  ["fewest", "Fewest points"],
  ["inactive", "Inactive"],
];

const searchFor = (n: number, group: Group) => `Search ${n} ${n === 1 ? WORDS[group].one : WORDS[group].many}`;

// Pledges only pay dues: who has, A to Z, with what points they have anyway.
function PledgesList({ people, linkRows }: { people: BrotherRow[]; linkRows: boolean }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const paid = people.filter((p) => p.paid).length;
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q));
  return (
    <section className="mt-4">
      <p className="text-[15px] text-muted">
        {paid} of {people.length} pledges paid dues.
      </p>
      <div className="mt-3">
        <SearchBox value={query} onChange={setQuery} placeholder={searchFor(people.length, "pledges")} />
      </div>
      {shown.length === 0 ? (
        q ? (
          <p className="mt-4 text-muted">Nobody matches &quot;{query}&quot;.</p>
        ) : (
          <EmptyState icon={PeopleIcon} className="mt-4">
            No pledges right now.
          </EmptyState>
        )
      ) : (
        <BrotherRows people={shown} myId={null} linkRows={linkRows} />
      )}
    </section>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  onEnter?: () => void;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{placeholder}</span>
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || !onEnter) return;
          e.preventDefault();
          onEnter();
        }}
        placeholder={placeholder}
        className="block h-11 w-full rounded-xl border border-control bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:ring-[0.5px] focus:ring-accent"
      />
    </label>
  );
}

// Everyone's points this quarter, searchable. Tap a brother to see what adds
// up to their points and remove what shouldn't count.
function BrothersList({ people, myId, linkRows }: { people: BrotherRow[]; myId: string | null; linkRows: boolean }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("name");
  const q = query.trim().toLowerCase();
  const active = people.filter((p) => !p.inactive);
  const done = active.filter((p) => p.total >= GOAL).length;
  const paid = active.filter((p) => p.paid).length;
  const inactiveCount = people.length - active.length;
  const shown = people
    .filter((p) => (view === "inactive" ? p.inactive : !p.inactive) && (!q || p.name.toLowerCase().includes(q)))
    .sort((a, b) => (view === "most" ? b.total - a.total : view === "fewest" ? a.total - b.total : 0));
  return (
    <section className="mt-4">
      <p className="text-[15px] text-muted">
        {done} of {active.length} active brothers have {GOAL} points. {paid} paid dues.
        {inactiveCount > 0 && ` ${inactiveCount} inactive.`}
      </p>
      <div className="mt-3">
        <SearchBox value={query} onChange={setQuery} placeholder={searchFor(people.length, "brothers")} />
      </div>
      <div className="mt-2 flex gap-1.5" role="group" aria-label="Sort or show inactive">
        {VIEWS.filter(([key]) => key !== "inactive" || inactiveCount > 0).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={chip(view === key, true)}
          >
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        q ? (
          <p className="mt-4 text-muted">Nobody matches &quot;{query}&quot;.</p>
        ) : (
          <EmptyState icon={PeopleIcon} className="mt-4">
            Nobody yet.
          </EmptyState>
        )
      ) : (
        <BrotherRows people={shown} myId={myId} linkRows={linkRows} />
      )}
    </section>
  );
}

function BrotherRows({ people, myId, linkRows }: { people: BrotherRow[]; myId: string | null; linkRows: boolean }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {people.map((p) => {
        const met = !p.inactive && !p.pledge && p.total >= GOAL;
        const row = (
          <>
            <Avatar name={p.name} imageUrl={p.imageUrl} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {p.name}
                {p.id === myId && <span className="font-normal text-muted"> (you)</span>}
              </span>
              {p.inactive && !p.pledge ? (
                <span className="mt-0.5 block">
                  <InactivePill />
                </span>
              ) : (
                <span className={`block text-sm ${p.paid ? "text-muted" : "text-red-700 dark:text-red-300"}`}>
                  {p.paid ? "Dues paid" : "Dues not paid"}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right">
              <span className={`block font-bold tabular-nums ${met ? "text-accent" : ""}`}>
                {met && <CheckIcon className="mr-1 inline h-4 w-4 [stroke-width:3]" />}
                {p.total}
              </span>
              {/* Inactive brothers and pledges don't need 100. */}
              <span className="block text-xs text-muted">{p.inactive || p.pledge ? "points" : `of ${GOAL}`}</span>
            </span>
          </>
        );
        return (
          <li key={p.id}>
            {linkRows ? (
              <Link
                href={p.id === myId ? "/points" : `/points/${p.id}`}
                className="flex items-center gap-3 py-2.5 transition active:opacity-70"
              >
                {row}
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
              </Link>
            ) : (
              <div className="flex items-center gap-3 py-2.5">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Board, on a brother's points: every entry, where it came from, and Remove. */
export function BrotherHistory({ items, now, name }: { items: HistoryItem[]; now: string; name: string }) {
  const at = new Date(now);
  return (
    <section className="mt-6">
      <h2 className={sectionTitle}>{name}&apos;s points</h2>
      {items.length === 0 ? (
        <EmptyState icon={TrophyIcon}>No points this quarter.</EmptyState>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {items.map((e) => {
            const label = requirement(e.category).label;
            return (
              <EntryItem
                key={e.id}
                title={e.note || label}
                detail={[label, e.source && SOURCE[e.source], timeAgo(new Date(e.at), at)].filter(Boolean).join(" · ")}
                points={e.points}
                label={`Remove ${e.points} ${label} points (${e.note ?? label})`}
                onRemove={() => removePoints(e.id)}
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Board: tick one or more brothers. Picked names show as chips above the list.
function BrothersChecklist({
  people,
  picked,
  setPicked,
  dues,
  group,
}: {
  people: BrotherRow[];
  picked: string[];
  setPicked: (ids: string[]) => void;
  dues: boolean; // adding dues: say who's already paid
  group: Group;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  return (
    <fieldset aria-label={WORDS[group].title}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{WORDS[group].title}</span>
        {picked.length > 0 && (
          <span className="text-sm text-muted">
            {picked.length} picked ·{" "}
            <button type="button" onClick={() => setPicked([])} className="font-semibold text-accent">
              Clear
            </button>
          </span>
        )}
      </div>
      {picked.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {picked.map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => toggle(id)}
                aria-label={`Unpick ${name(id)}`}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-navy pl-3 pr-2 text-sm font-semibold text-white"
              >
                {name(id)} <XIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2">
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder={`Search ${WORDS[group].one}`}
          // Enter ticks the only match, so you can type a name, Enter, the next name, Enter…
          onEnter={() => {
            if (shown.length !== 1) return;
            if (!picked.includes(shown[0].id)) setPicked([...picked, shown[0].id]);
            setQuery("");
          }}
        />
      </div>
      {/* relative: keeps the hidden checkboxes inside the scrolling list (otherwise they stretch the page). */}
      <ul className="relative mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line px-3">
        {shown.length === 0 && <li className="py-3 text-muted">Nobody matches &quot;{query}&quot;.</li>}
        {shown.map((p) => {
          const on = picked.includes(p.id);
          return (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 py-2.5">
                <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="peer sr-only" />
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${
                    on ? "border-navy bg-navy text-white" : "border-control"
                  }`}
                >
                  {on && <CheckIcon className="h-4 w-4 [stroke-width:3]" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {dues && p.paid ? (
                  <span className="shrink-0 text-sm text-muted">Already paid</span>
                ) : (
                  p.inactive && <span className="shrink-0 text-sm text-muted">Inactive</span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

const DUES_NOTE = "Dues paid";

export function AddPoints({ group, people, initial }: { group: Group; people: BrotherRow[]; initial: string | null }) {
  const [picked, setPicked] = useState<string[]>(initial && people.some((p) => p.id === initial) ? [initial] : []);
  const start: Category = group === "pledges" ? "dues" : "service"; // pledges only pay dues
  const [category, setCategory] = useState<Category>(start);
  const [points, setPoints] = useState(requirement(start).perEvent);
  const [note, setNote] = useState(start === "dues" ? DUES_NOTE : "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const dues = category === "dues";
  const amount = dues ? requirement("dues").max : points;

  function pick(c: Category) {
    setCategory(c);
    setPoints(requirement(c).perEvent);
    // Dues always mean the same thing; fill in the note (and clear it again after).
    if (c === "dues" && !note.trim()) setNote(DUES_NOTE);
    if (c !== "dues" && note === DUES_NOTE) setNote("");
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (picked.length === 0) {
      setMessage({ ok: false, text: `Tick at least one ${WORDS[group].one}.` });
      return;
    }
    startTransition(async () => {
      const r = await addPoints({ memberIds: picked, category, points: amount, note });
      if (!r.ok) {
        setMessage({ ok: false, text: r.error });
        return;
      }
      const who = (n: number, ids: string[]) =>
        n === 1 ? (people.find((p) => ids.includes(p.id))?.name ?? `1 ${WORDS[group].one}`) : `${n} ${WORDS[group].many}`;
      const paidBefore = picked.filter((id) => people.find((p) => p.id === id)?.paid);
      const text = dues
        ? [
            r.added > 0 && `Marked ${who(r.added, picked.filter((id) => !paidBefore.includes(id)))} paid.`,
            r.skipped > 0 && `${who(r.skipped, paidBefore)} had already paid.`,
          ]
            .filter(Boolean)
            .join(" ")
        : `Added ${amount} ${requirement(category).label} points for ${who(r.added, picked)}.`;
      setMessage({ ok: true, text });
      setPicked([]);
      if (!dues) setNote("");
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <label className="block">
        <span className="font-semibold">What for</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          required
          maxLength={120}
          placeholder="e.g. Food bank volunteering"
          className={`mt-1 ${field}`}
        />
      </label>
      <div className="flex gap-3">
        <label className="block min-w-0 flex-1">
          <span className="font-semibold">Counts toward</span>
          <select value={category} onChange={(e) => pick(e.target.value as Category)} className={`mt-1 ${field}`}>
            {REQUIREMENTS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block w-24 shrink-0">
          <span className="font-semibold">Points</span>
          <input
            type="number"
            inputMode="numeric"
            min={-30}
            max={30}
            value={amount}
            disabled={dues}
            onChange={(e) => setPoints(Number(e.target.value))}
            className={`mt-1 ${field} disabled:opacity-60`}
          />
        </label>
      </div>
      <BrothersChecklist people={people} picked={picked} setPicked={setPicked} dues={dues} group={group} />
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? successBox : errorBox}>
          {message.text}
        </p>
      )}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? (
          <>
            <Spinner /> {dues ? "Saving…" : "Adding…"}
          </>
        ) : dues ? (
          "Mark paid"
        ) : (
          "Add points"
        )}
      </button>
    </form>
  );
}

/** What the board added this quarter, newest first, each with a Remove. */
function AddedList({ entries }: { entries: BoardEntry[] }) {
  if (entries.length === 0) {
    return (
      <EmptyState icon={TrophyIcon} className="mt-4">
        Nothing added yet this quarter.
      </EmptyState>
    );
  }
  return (
    <ul className={`${panel} mt-4 divide-y divide-line px-4`}>
      {entries.map((e) => (
        <EntryItem
          key={e.id}
          title={e.name}
          detail={`${e.note} · ${requirement(e.category).label}`}
          points={e.points}
          label={`Remove ${e.name}'s ${e.points} points`}
          onRemove={() => removePoints(e.id)}
        />
      ))}
    </ul>
  );
}

// One entry with a two-tap Remove.
function EntryItem({
  title,
  detail,
  points,
  label,
  onRemove,
}: {
  title: string;
  detail: string;
  points: number;
  label: string;
  onRemove: () => Promise<unknown>;
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <span className="shrink-0 font-bold tabular-nums">{points > 0 ? `+${points}` : points}</span>
      <RemoveButton label={label} onRemove={onRemove} />
    </li>
  );
}
