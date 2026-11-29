"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { GOAL, REQUIREMENTS, requirement, type Category } from "@/lib/points";
import type { BoardEntry, BrotherRow, HistoryItem, Source } from "@/lib/points-data";
import { timeAgo } from "@/lib/time";
import Avatar from "./avatar";
import { CheckIcon, ChevronRight, SearchIcon, XIcon } from "./icons";
import InactivePill from "./inactive-pill";
import { addPoints, removePoints } from "./points-actions";
import { Spinner } from "./spinner";
import { card, chip, field, primaryButton, sectionTitle } from "./ui";

const SOURCE: Record<Source, string> = {
  checkin: "Check-in",
  sheet: "From the sheet",
  dues: "Marked paid",
  board: "Added by the board",
};

type Tab = "brothers" | "add";

// Board, this quarter: two tabs. "Brothers" lists everyone's points (tap one
// to open their page); "Add points" gives the same points, or dues, to many at once.
export function ManagePoints({
  people,
  entries,
  myId,
  addFor,
}: {
  people: BrotherRow[];
  entries: BoardEntry[];
  myId: string | null;
  addFor: string | null; // opened from a brother's page: start on Add points with them ticked
}) {
  const [tab, setTab] = useState<Tab>(addFor ? "add" : "brothers");
  return (
    <>
      <div role="tablist" aria-label="Brothers' points" className="mt-4 flex gap-2">
        {(
          [
            ["brothers", "Brothers"],
            ["add", "Add points or dues"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            onClick={() => setTab(key)}
            className={chip(tab === key)}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Both stay mounted, so a half-filled form survives switching tabs. */}
      <div role="tabpanel" id="panel-brothers" aria-labelledby="tab-brothers" hidden={tab !== "brothers"}>
        <BrothersList people={people} myId={myId} />
      </div>
      <div role="tabpanel" id="panel-add" aria-labelledby="tab-add" hidden={tab !== "add"}>
        <AddPoints people={people} entries={entries} initial={addFor} />
      </div>
    </>
  );
}

type Sort = "name" | "most" | "fewest";
const SORTS: [Sort, string][] = [
  ["name", "A–Z"],
  ["most", "Most points"],
  ["fewest", "Fewest points"],
];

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
        className="block h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:bg-background"
      />
    </label>
  );
}

// Everyone's points this quarter, searchable. Tap a brother to see what adds
// up to their points and remove what shouldn't count.
function BrothersList({ people, myId }: { people: BrotherRow[]; myId: string | null }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const q = query.trim().toLowerCase();
  const matching = (q ? people.filter((p) => p.name.toLowerCase().includes(q)) : [...people]).sort((a, b) =>
    sort === "most" ? b.total - a.total : sort === "fewest" ? a.total - b.total : 0,
  );
  const active = people.filter((p) => !p.inactive);
  const done = active.filter((p) => p.total >= GOAL).length;
  const paid = active.filter((p) => p.paid).length;
  const inactiveCount = people.length - active.length;
  const inactiveShown = matching.filter((p) => p.inactive);
  return (
    <section className="mt-4">
      <p className="text-[15px] text-muted">
        {done} of {active.length} active brothers have {GOAL} points. {paid} paid dues.
        {inactiveCount > 0 && ` ${inactiveCount} inactive.`} Tap a brother to see or remove their points, or to mark
        them inactive.
      </p>
      <div className="mt-3">
        <SearchBox value={query} onChange={setQuery} placeholder={`Search ${people.length} brothers`} />
      </div>
      <div className="mt-2 flex gap-2 overflow-x-auto" role="group" aria-label="Sort">
        {SORTS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={sort === key}
            onClick={() => setSort(key)}
            className={`${chip(sort === key)} h-8 px-3 text-sm`}
          >
            {label}
          </button>
        ))}
      </div>
      {matching.length === 0 ? (
        <p className="mt-4 text-muted">Nobody matches &quot;{query}&quot;.</p>
      ) : (
        <>
          <BrotherRows people={matching.filter((p) => !p.inactive)} myId={myId} />
          {inactiveShown.length > 0 && (
            <>
              <h3 className="mt-6 font-bold">Inactive this quarter ({inactiveShown.length})</h3>
              <BrotherRows people={inactiveShown} myId={myId} />
            </>
          )}
        </>
      )}
    </section>
  );
}

function BrotherRows({ people, myId }: { people: BrotherRow[]; myId: string | null }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {people.map((p) => {
        const met = !p.inactive && p.total >= GOAL;
        return (
          <li key={p.id}>
            <Link
              href={p.id === myId ? "/points" : `/points/${p.id}`}
              className="flex items-center gap-3 py-2.5 transition active:opacity-70"
            >
              <Avatar name={p.name} imageUrl={p.imageUrl} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {p.name}
                  {p.id === myId && <span className="font-normal text-muted"> (you)</span>}
                </span>
                {p.inactive ? (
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
                <span className="block text-xs text-muted">{p.inactive ? "points" : `of ${GOAL}`}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
            </Link>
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
        <p className="mt-2 text-muted">No points this quarter.</p>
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
}: {
  people: BrotherRow[];
  picked: string[];
  setPicked: (ids: string[]) => void;
  dues: boolean; // adding dues: say who's already paid
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  return (
    <fieldset aria-label="Brothers">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">Brothers</span>
        <span className="text-sm text-muted">
          {picked.length === 0 ? "Tick everyone who gets them" : `${picked.length} picked`}
          {picked.length > 0 && (
            <>
              {" · "}
              <button type="button" onClick={() => setPicked([])} className="font-semibold text-accent">
                Clear
              </button>
            </>
          )}
        </span>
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
          placeholder="Search, then Enter to tick"
          // Enter ticks the only match, so you can type a name, Enter, the next name, Enter…
          onEnter={() => {
            if (shown.length !== 1) return;
            if (!picked.includes(shown[0].id)) setPicked([...picked, shown[0].id]);
            setQuery("");
          }}
        />
      </div>
      <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line px-3">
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
                    on ? "border-navy bg-navy text-white" : "border-line"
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

export function AddPoints({
  people,
  entries,
  initial,
}: {
  people: BrotherRow[];
  entries: BoardEntry[];
  initial: string | null;
}) {
  const [picked, setPicked] = useState<string[]>(initial && people.some((p) => p.id === initial) ? [initial] : []);
  const [category, setCategory] = useState<Category>("service");
  const [points, setPoints] = useState(requirement("service").perEvent);
  const [note, setNote] = useState("");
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
      setMessage({ ok: false, text: "Tick at least one brother." });
      return;
    }
    startTransition(async () => {
      const r = await addPoints({ memberIds: picked, category, points: amount, note });
      if (!r.ok) {
        setMessage({ ok: false, text: r.error });
        return;
      }
      const who = (n: number, ids: string[]) =>
        n === 1 ? (people.find((p) => ids.includes(p.id))?.name ?? "1 brother") : `${n} brothers`;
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
    <section className="mt-4">
      <p className="text-[15px] text-muted">
        For dues and points that don&apos;t come from a check-in, for one brother or many at once. Use a
        negative number to take points away.
      </p>
      <form onSubmit={onSubmit} className="mt-3 space-y-4">
        <BrothersChecklist people={people} picked={picked} setPicked={setPicked} dues={dues} />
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
        {dues && (
          <p className="-mt-2 text-sm text-muted">
            Dues are always {requirement("dues").max} points, once a quarter. To undo one, open that brother and
            remove it.
          </p>
        )}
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
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={`rounded-lg px-3 py-2 text-[15px] ${
              message.ok ? "bg-accent/10 text-accent" : "bg-red-500/10 text-red-700 dark:text-red-300"
            }`}
          >
            {message.text}
          </p>
        )}
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? (
            <>
              <Spinner /> {dues ? "Saving…" : "Adding…"}
            </>
          ) : dues ? (
            picked.length > 1 ? `Mark ${picked.length} brothers paid` : "Mark paid"
          ) : picked.length > 1 ? (
            `Add ${amount} points for ${picked.length} brothers`
          ) : (
            "Add points"
          )}
        </button>
      </form>

      {entries.length > 0 && (
        <div className={`${card} mt-6`}>
          <h3 className="font-bold">Added this quarter</h3>
          <ul className="mt-1 divide-y divide-line">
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
        </div>
      )}
    </section>
  );
}

// One entry with a two-tap Remove (the first tap turns it red).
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
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <span className="shrink-0 font-bold tabular-nums">{points > 0 ? `+${points}` : points}</span>
      {confirm ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => void (await onRemove()))}
          className="h-9 shrink-0 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? <Spinner className="h-4 w-4" /> : "Remove"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirm(true)}
          aria-label={label}
          className="h-9 shrink-0 rounded-lg px-2 text-sm font-semibold text-red-600 dark:text-red-400"
        >
          Remove
        </button>
      )}
    </li>
  );
}
