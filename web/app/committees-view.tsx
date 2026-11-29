"use client";

import { useState, useTransition } from "react";
import type { RsvpPerson } from "@/lib/rsvp";
import { addCommittee, joinCommittee, removeCommittee, setLeadOf, updateCommittee } from "./committee-actions";
import { CheckIcon, PlusIcon, XIcon } from "./icons";
import { Spinner } from "./spinner";
import { field, primaryButton, sectionTitle } from "./ui";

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
        aria-label={on ? `Leave ${name}` : `Join ${name}`}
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
      {on && !error && <p className="mt-1 text-xs text-muted">Tap to leave</p>}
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
        <span className="mt-1 block text-sm text-muted">
          A calendar event is this committee&apos;s meeting when its title has &ldquo;Committee&rdquo; and one of these
          names, or is exactly one of them.
        </span>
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
      <span className="block text-sm text-muted">
        They can send announcements to this committee and add its meetings to the calendar.
      </span>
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

/** Board: leads, rename, change the other names, or remove (two taps). */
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
  const [confirm, setConfirm] = useState(false);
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
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className="h-11 flex-1 rounded-xl bg-navy font-semibold text-white disabled:opacity-60">
            {pending ? <Spinner /> : "Save"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => (confirm ? run(() => removeCommittee(id), "Removed.") : setConfirm(true))}
            onBlur={() => setConfirm(false)}
            className={`h-11 flex-1 rounded-xl font-semibold disabled:opacity-60 ${
              confirm ? "bg-red-600 text-white" : "border border-line bg-background text-red-700 dark:text-red-300"
            }`}
          >
            {confirm ? "Tap again to remove" : "Remove committee"}
          </button>
        </div>
      </form>
    </details>
  );
}

/** Board: add a committee, or one tap on a suggestion from this quarter's calendar. */
export function AddCommittee({ suggestions }: { suggestions: string[] }) {
  const [name, setName] = useState("");
  const [other, setOther] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const add = (n: string, o: string) => {
    setMessage(null);
    startTransition(async () => {
      const r = await addCommittee(n, o);
      if (r.ok) {
        setMessage({ ok: true, text: `Added ${n.trim()}.` });
        setName("");
        setOther("");
      } else {
        setMessage({ ok: false, text: r.error });
      }
    });
  };
  return (
    <section className="mt-10">
      <h2 className={sectionTitle}>Add a committee</h2>
      {suggestions.length > 0 && (
        <>
          <p className="mt-1 text-[15px] text-muted">On this quarter&apos;s calendar:</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => add(s, "")}
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-accent/10 pl-3 pr-4 text-[15px] font-semibold text-accent transition active:opacity-80 disabled:opacity-60"
                >
                  <PlusIcon className="h-4 w-4" /> {s}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          add(name, other);
        }}
      >
        <NamesFields name={name} setName={setName} other={other} setOther={setOther} />
        {message && (
          <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-[15px] text-accent" : errorText}>
            {message.text}
          </p>
        )}
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? <Spinner /> : "Add committee"}
        </button>
      </form>
    </section>
  );
}
