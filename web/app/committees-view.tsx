"use client";

import { useState, useTransition } from "react";
import type { RsvpPerson } from "@/lib/rsvp";
import { addCommittee, joinCommittee, setLeadOf, updateCommittee } from "./committee-actions";
import { CheckIcon, PlusIcon, XIcon } from "./icons";
import PageHeader from "./page-header";
import { Spinner } from "./spinner";
import { card, field, primaryButton } from "./ui";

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

/**
 * The page title, with a + for the board to add a committee that isn't on
 * the calendar. `children` (the quarter) goes under the title, above the form.
 */
export function CommitteesHeader({ canAdd, children }: { canAdd: boolean; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [other, setOther] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function add() {
    setError(null);
    startTransition(async () => {
      const r = await addCommittee(name, other);
      if (!r.ok) return setError(r.error);
      setName("");
      setOther("");
      setOpen(false);
    });
  }
  return (
    <>
      <PageHeader title="Committees">
        {canAdd && (
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? "Close" : "Add a committee"}
            title={open ? "Close" : "Add a committee"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy text-white transition active:opacity-80"
          >
            {open ? <XIcon className="h-5 w-5" /> : <PlusIcon className="h-5 w-5" />}
          </button>
        )}
      </PageHeader>
      {children}
      {open && (
        <form
          className={`${card} mt-4 space-y-3`}
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <NamesFields name={name} setName={setName} other={other} setOther={setOther} />
          {error && <p role="alert" className={errorText}>{error}</p>}
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? <Spinner /> : "Add committee"}
          </button>
        </form>
      )}
    </>
  );
}
