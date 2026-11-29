"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CHECKIN_CATEGORIES, requirement, type Category } from "@/lib/points";
import type { BoardEntry, DuesRow, HistoryItem, Source } from "@/lib/points-data";
import Avatar from "./avatar";
import { CheckIcon, SearchIcon, XIcon } from "./icons";
import { timeAgo } from "@/lib/time";
import { addPoints, removePoints, setDues } from "./points-actions";
import { Spinner } from "./spinner";
import { card, field, primaryButton, sectionTitle } from "./ui";

const SOURCE: Record<Source, string> = {
  checkin: "Check-in",
  sheet: "From the sheet",
  dues: "Marked paid",
  board: "Added by the board",
};

// Board: pick any brother to open their points (the leaderboard only shows the top 10).
export function BrotherPicker({ people }: { people: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <section className="mt-4">
      <h2 className={sectionTitle}>A brother&apos;s points</h2>
      <p className="mt-1 text-[15px] text-muted">
        See what adds up to anyone&apos;s points, and remove what shouldn&apos;t count, like a test check-in.
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Brother</span>
        <select
          defaultValue=""
          onChange={(e) => e.target.value && router.push(`/points/${e.target.value}`)}
          className={field}
        >
          <option value="">Pick a brother</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    </section>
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

// Board: mark who's paid dues, and add points that don't come from a check-in.
export function DuesList({ people }: { people: DuesRow[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.name.toLowerCase().includes(q)) : people;
  const paid = people.filter((p) => p.paid).length;
  return (
    <section className="mt-4">
      <h2 className={sectionTitle}>Dues</h2>
      <p className="mt-1 text-[15px] text-muted">
        {paid} of {people.length} paid this quarter. Paying counts as the full {requirement("dues").max} dues points.
      </p>
      <label className="relative mt-3 block">
        <span className="sr-only">Search</span>
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search brothers"
          className="block h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:bg-background"
        />
      </label>
      <ul className="mt-2 divide-y divide-line">
        {shown.map((p) => (
          <DuesItem key={p.id} person={p} />
        ))}
      </ul>
    </section>
  );
}

function DuesItem({ person }: { person: DuesRow }) {
  const [paid, setPaid] = useState(person.paid);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  function toggle() {
    const next = !paid;
    setPaid(next); // show it right away; undo if saving fails
    setError(false);
    startTransition(async () => {
      const r = await setDues(person.id, next);
      if (!r.ok) {
        setPaid(!next);
        setError(true);
      }
    });
  }
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar name={person.name} imageUrl={person.imageUrl} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{person.name}</span>
        {error && <span className="block text-sm text-red-600 dark:text-red-400">Couldn&apos;t save. Try again.</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={paid}
        aria-label={`${person.name} paid dues`}
        onClick={toggle}
        disabled={pending}
        className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${paid ? "bg-navy" : "bg-line"}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${paid ? "left-[24px]" : "left-1"}`}
        />
      </button>
    </li>
  );
}

// Board: tick one or more brothers. Picked names show as chips above the list.
function BrothersChecklist({
  people,
  picked,
  setPicked,
}: {
  people: { id: string; name: string }[];
  picked: string[];
  setPicked: (ids: string[]) => void;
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
      <label className="relative mt-2 block">
        <span className="sr-only">Search brothers</span>
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter ticks the only match, so you can type a name, Enter, the next name, Enter…
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (shown.length === 1) {
              if (!picked.includes(shown[0].id)) setPicked([...picked, shown[0].id]);
              setQuery("");
            }
          }}
          placeholder="Search brothers"
          className="block h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:bg-background"
        />
      </label>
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
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

export function AddPoints({ people, entries }: { people: { id: string; name: string }[]; entries: BoardEntry[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [category, setCategory] = useState<Category>("service");
  const [points, setPoints] = useState(requirement("service").perEvent);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (picked.length === 0) {
      setMessage({ ok: false, text: "Tick at least one brother." });
      return;
    }
    startTransition(async () => {
      const r = await addPoints({ memberIds: picked, category, points, note });
      if (r.ok) {
        const who =
          r.added === 1 ? (people.find((p) => p.id === picked[0])?.name ?? "1 brother") : `${r.added} brothers`;
        setMessage({ ok: true, text: `Added ${points} ${requirement(category).label} points for ${who}.` });
        setPicked([]);
        setNote("");
      } else {
        setMessage({ ok: false, text: r.error });
      }
    });
  }

  return (
    <section className="mt-10">
      <h2 className={sectionTitle}>Add points</h2>
      <p className="mt-1 text-[15px] text-muted">
        For points that don&apos;t come from a check-in, for one brother or many at once. Use a negative
        number to take points away.
      </p>
      <form onSubmit={onSubmit} className="mt-3 space-y-4">
        <BrothersChecklist people={people} picked={picked} setPicked={setPicked} />
        <div className="flex gap-3">
          <label className="block min-w-0 flex-1">
            <span className="font-semibold">Counts toward</span>
            <select
              value={category}
              onChange={(e) => {
                const c = e.target.value as Category;
                setCategory(c);
                setPoints(requirement(c).perEvent);
              }}
              className={`mt-1 ${field}`}
            >
              {CHECKIN_CATEGORIES.map((c) => (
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
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              className={`mt-1 ${field}`}
            />
          </label>
        </div>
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
              <Spinner /> Adding…
            </>
          ) : picked.length > 1 ? (
            `Add ${points} points for ${picked.length} brothers`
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
