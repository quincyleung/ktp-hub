"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { RsvpPerson } from "@/lib/rsvp";
import { addCommittee, joinCommittee, setLeadOf, updateCommittee } from "./committee-actions";
import Avatar from "./avatar";
import { CheckIcon, PlusIcon, SearchIcon, XIcon } from "./icons";
import PageHeader from "./page-header";
import { Spinner } from "./spinner";
import { card, field } from "./ui";

const errorText = "mt-2 text-sm text-red-700 dark:text-red-300";

/** Join, or "Joined" with a tap to leave. */
export function JoinButton({ id, name, joined }: { id: string; name: string; joined: boolean }) {
  const [on, setOn] = useState(joined);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function toggle() {
    const next = !on;
    setOn(next); // show it right away; undo if saving fails
    setError(null);
    startTransition(async () => {
      const r = await joinCommittee(id, next);
      if (!r.ok) {
        setOn(!next);
        setError(r.error);
      }
    });
  }
  return (
    <div className="shrink-0 text-right">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? `Joined ${name}` : `Join ${name}`}
        className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 font-semibold transition active:opacity-80 disabled:opacity-60 ${
          on ? "border border-line bg-background text-accent" : "bg-navy text-white"
        }`}
      >
        {on ? (
          <>
            <CheckIcon className="h-4 w-4 [stroke-width:3]" /> Joined
          </>
        ) : (
          "Join"
        )}
      </button>
      {error && <p role="alert" className={errorText}>{error}</p>}
    </div>
  );
}

function NamesFields({
  name,
  setName,
  other,
  setOther,
}: {
  name: string;
  setName: (v: string) => void;
  other: string;
  setOther: (v: string) => void;
}) {
  return (
    <>
      <label className="block">
        <span className="font-semibold">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={60}
          placeholder="e.g. Professional Development"
          className={`mt-1 ${field}`}
        />
      </label>
      <label className="block">
        <span className="font-semibold">Other names on the calendar</span>
        <input
          value={other}
          onChange={(e) => setOther(e.target.value)}
          placeholder="e.g. Prof Dev (commas between)"
          className={`mt-1 ${field}`}
        />
      </label>
    </>
  );
}

/** Board: who leads the committee. They can post to it and add its meetings. */
function LeadsPicker({ id, leads, people }: { id: string; leads: RsvpPerson[]; people: { id: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (memberId: string, lead: boolean) => {
    setError(null);
    startTransition(async () => {
      const r = await setLeadOf(id, memberId, lead);
      if (!r.ok) setError(r.error);
    });
  };
  const picked = new Set(leads.map((l) => l.id));
  return (
    <div>
      <span className="font-semibold">Leads</span>
      {leads.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {leads.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => set(l.id, false)}
                aria-label={`Remove ${l.name} as a lead`}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-navy pl-3 pr-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {l.name} <XIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="mt-2 block">
        <span className="sr-only">Add a lead</span>
        <select
          value=""
          disabled={pending}
          onChange={(e) => e.target.value && set(e.target.value, true)}
          className={field}
        >
          <option value="">{pending ? "Saving…" : "Add a lead"}</option>
          {people
            .filter((p) => !picked.has(p.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      {error && <p role="alert" className={errorText}>{error}</p>}
    </div>
  );
}

/** Board: leads, rename, or change the other names. */
export function CommitteeEditor({
  id,
  name,
  aliases,
  leads,
  people,
}: {
  id: string;
  name: string;
  aliases: string[];
  leads: RsvpPerson[];
  people: { id: string; name: string }[];
}) {
  const [newName, setNewName] = useState(name);
  const [other, setOther] = useState(aliases.join(", "));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) => {
    setMessage(null);
    startTransition(async () => {
      const r = await fn();
      setMessage(r.ok ? { ok: true, text: done } : { ok: false, text: r.error });
    });
  };
  return (
    <details className="group/edit mt-3 border-t border-line pt-2">
      <summary className="cursor-pointer list-none py-1 text-sm font-semibold text-accent [&::-webkit-details-marker]:hidden">
        {aliases.length > 0 && <span className="font-normal text-muted">Also called {aliases.join(", ")} · </span>}
        <span className="group-open/edit:hidden">Edit</span>
        <span className="hidden group-open/edit:inline">Close</span>
      </summary>
      <div className="mt-2">
        <LeadsPicker id={id} leads={leads} people={people} />
      </div>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => updateCommittee(id, newName, other), "Saved.");
        }}
      >
        <NamesFields name={newName} setName={setNewName} other={other} setOther={setOther} />
        {message && (
          <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-accent" : errorText}>
            {message.text}
          </p>
        )}
        <button type="submit" disabled={pending} className="h-11 w-full rounded-xl bg-navy font-semibold text-white disabled:opacity-60">
          {pending ? <Spinner /> : "Save"}
        </button>
      </form>
    </details>
  );
}

type Brother = { id: string; name: string; imageUrl: string | null };

/**
 * The page title, with a + for the board to add a committee that isn't on
 * the calendar. `children` (the quarter) goes under the title.
 */
export function CommitteesHeader({
  canAdd,
  people,
  children,
}: {
  canAdd: boolean;
  people: Brother[];
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title="Committees">
        {canAdd && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Add a committee"
            title="Add a committee"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-white transition active:opacity-80"
          >
            <PlusIcon className="h-5 w-5" />
          </button>
        )}
      </PageHeader>
      {children}
      {canAdd && <AddCommitteeSheet open={open} onClose={() => setOpen(false)} people={people} />}
    </>
  );
}

// Slides up from the bottom, like a phone's "New contact" sheet: Cancel and
// Add along the top, then the name and who leads it.
function AddCommitteeSheet({
  open,
  onClose,
  people,
}: {
  open: boolean;
  onClose: () => void;
  people: Brother[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [leads, setLeads] = useState<Brother[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      nameBox.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  function reset() {
    setName("");
    setLeads([]);
    setQuery("");
    setError(null);
  }
  function close() {
    reset();
    onClose();
  }

  const q = query.trim().toLowerCase();
  const picked = new Set(leads.map((l) => l.id));
  const matches = q
    ? people
        .filter((p) => !picked.has(p.id) && p.name.toLowerCase().includes(q))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
        .slice(0, 6)
    : [];
  function pick(p: Brother) {
    setLeads((ls) => [...ls, p]);
    setQuery("");
    search.current?.focus();
  }

  function add() {
    setError(null);
    startTransition(async () => {
      const r = await addCommittee(name, leads.map((l) => l.id));
      if (r.ok) close();
      else setError(r.error);
    });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-committee"
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="mx-auto mb-0 mt-auto h-[calc(100dvh-env(safe-area-inset-top)-2.5rem)] max-h-none w-full max-w-md rounded-t-2xl bg-background p-0 text-foreground shadow-2xl transition-transform duration-300 ease-out backdrop:bg-black/40 starting:translate-y-full"
    >
      <form
        className="flex h-full flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-line px-2 py-1.5">
          <button type="button" onClick={close} className="h-11 justify-self-start px-2 text-[17px] text-accent">
            Cancel
          </button>
          <h2 id="new-committee" className="text-[17px] font-semibold">
            New committee
          </h2>
          <button
            type="submit"
            disabled={pending || !name.trim()}
            className="h-11 justify-self-end px-2 text-[17px] font-semibold text-accent disabled:text-muted"
          >
            {pending ? <Spinner /> : "Add"}
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-5">
          <label className="block">
            <span className="font-semibold">Name</span>
            <input
              ref={nameBox}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              autoCapitalize="words"
              placeholder="e.g. Professional Development"
              className={`mt-1 ${field}`}
            />
          </label>

          <div>
            <label htmlFor="new-committee-lead" className="font-semibold">
              Committee lead
            </label>
            {leads.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {leads.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => setLeads((ls) => ls.filter((x) => x.id !== l.id))}
                      aria-label={`Remove ${l.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-navy pl-3 pr-2 text-sm font-semibold text-white"
                    >
                      {l.name} <XIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <span className="relative mt-2 block">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
              <input
                id="new-committee-lead"
                ref={search}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  // Enter picks the top match instead of adding the committee.
                  if (e.key === "Enter" && q) {
                    e.preventDefault();
                    if (matches[0]) pick(matches[0]);
                  }
                }}
                placeholder={leads.length > 0 ? "Add another" : "Search brothers"}
                autoComplete="off"
                className={`${field} pl-10`}
              />
            </span>
            {matches.length > 0 && (
              <ul className={`${card} mt-2 divide-y divide-line p-0`}>
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => pick(p)}
                      className="flex h-12 w-full items-center gap-3 px-4 text-left transition active:bg-line/60"
                    >
                      <Avatar name={p.name} imageUrl={p.imageUrl} size={28} />
                      <span className="truncate font-semibold">{p.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {q && matches.length === 0 && <p className="mt-2 text-[15px] text-muted">No one matches.</p>}
          </div>

          {error && <p role="alert" className={errorText}>{error}</p>}
        </div>
      </form>
    </dialog>
  );
}
