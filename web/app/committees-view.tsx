"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addCommittee, joinCommittee, updateCommittee } from "./committee-actions";
import Avatar from "./avatar";
import { CheckIcon, PlusIcon, SearchIcon, XIcon } from "./icons";
import PageHeader from "./page-header";
import { Spinner } from "./spinner";
import { errorBox, errorText, field, primaryButton, secondaryButton, successBox } from "./ui";

/** Join, or "Joined" with a tap to leave. A committee's leads are in it for good (no leaving). */
export function JoinButton({ id, name, joined, leading = false }: { id: string; name: string; joined: boolean; leading?: boolean }) {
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
  if (leading) {
    return (
      <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-background px-4 font-semibold text-accent">
        <CheckIcon className="h-4 w-4 [stroke-width:3]" /> Joined
      </span>
    );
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
      {error && (
        <p role="alert" className={`mt-2 ${errorText}`}>
          {error}
        </p>
      )}
    </div>
  );
}

type Brother = { id: string; name: string; imageUrl: string | null };

// Who leads a committee, in both adding one and Edit: their names as chips
// (tap one to take it off), then a box to type a name and tap a brother who
// matches. Enter picks the top match.
function LeadSearch({
  inputId,
  leads,
  people,
  onAdd,
  onRemove,
}: {
  inputId: string;
  leads: Brother[];
  people: Brother[];
  onAdd: (p: Brother) => void;
  onRemove: (id: string) => void;
}) {
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const picked = new Set(leads.map((l) => l.id));
  const matches = q
    ? people
        .filter((p) => !picked.has(p.id) && p.name.toLowerCase().includes(q))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
        .slice(0, 4)
    : [];
  function pick(p: Brother) {
    onAdd(p);
    setQuery("");
    search.current?.focus();
  }
  return (
    <div>
      <label htmlFor={inputId} className="font-semibold">
        Committee lead
      </label>
      {leads.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {leads.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => onRemove(l.id)}
                aria-label={`Remove ${l.name}`}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-navy pl-3 pr-2 text-sm font-semibold text-white"
              >
                {l.name} <XIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <span className="relative mt-1 block">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          id={inputId}
          ref={search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // Enter picks the top match instead of saving the form.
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
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {matches.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => pick(p)}
                className="flex h-11 w-full items-center gap-3 px-3 text-left transition active:bg-line/60"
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
  );
}

// The committee's name box, the same in adding one and Edit.
const nameField = (value: string, onChange: (v: string) => void, ref?: React.Ref<HTMLInputElement>) => (
  <label className="block">
    <span className="font-semibold">Name</span>
    <input
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required
      maxLength={60}
      autoCapitalize="words"
      placeholder="e.g. Professional Development"
      className={`mt-1 ${field}`}
    />
  </label>
);

/**
 * Board: the same questions as adding a committee (name and who leads it),
 * plus its other names on the calendar, saved together.
 */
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
  leads: Brother[];
  people: Brother[];
}) {
  const [newName, setNewName] = useState(name);
  const [newLeads, setNewLeads] = useState<Brother[]>(leads);
  const [other, setOther] = useState(aliases.join(", "));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  function save() {
    setMessage(null);
    startTransition(async () => {
      const r = await updateCommittee(id, newName, other, newLeads.map((l) => l.id));
      setMessage(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
    });
  }
  return (
    <details className="group/edit mt-3 border-t border-line pt-2">
      <summary className="cursor-pointer list-none py-1 text-sm font-semibold text-accent [&::-webkit-details-marker]:hidden">
        {aliases.length > 0 && <span className="font-normal text-muted">Also called {aliases.join(", ")} · </span>}
        <span className="group-open/edit:hidden">Edit</span>
        <span className="hidden group-open/edit:inline">Close</span>
      </summary>
      <form
        className="mt-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="space-y-4">
          {nameField(newName, setNewName)}
          <LeadSearch
            inputId={`lead-${id}`}
            leads={newLeads}
            people={people}
            onAdd={(p) => setNewLeads((ls) => [...ls, p])}
            onRemove={(m) => setNewLeads((ls) => ls.filter((l) => l.id !== m))}
          />
          <label className="block">
            <span className="font-semibold">Other names on the calendar</span>
            <input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder="e.g. Prof Dev (commas between)"
              className={`mt-1 ${field}`}
            />
          </label>
          {message && (
            <p role={message.ok ? "status" : "alert"} className={message.ok ? successBox : errorBox}>
              {message.text}
            </p>
          )}
        </div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? <Spinner /> : "Save"}
        </button>
      </form>
    </details>
  );
}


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
      {canAdd && <AddCommitteeDialog open={open} onClose={() => setOpen(false)} people={people} />}
    </>
  );
}

// A small card in the upper part of the screen, sized to its two questions
// (like the Photos app's "New Album" box). It sits high so a phone's keyboard,
// which takes about the bottom 40% of the screen, opens below it.
function AddCommitteeDialog({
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
  const [name, setName] = useState("");
  const [leads, setLeads] = useState<Brother[]>([]);
  const [round, setRound] = useState(0); // a new one clears the lead search box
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
    setRound((r) => r + 1);
    setError(null);
  }
  function close() {
    reset();
    onClose();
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
      className="mx-auto mb-auto mt-[max(calc(env(safe-area-inset-top)+1rem),12svh)] max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-surface p-5 text-foreground shadow-2xl transition duration-200 ease-out backdrop:bg-black/40 starting:scale-95 starting:opacity-0"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="space-y-4">
          <h2 id="new-committee" className="text-center text-[17px] font-semibold">
            New committee
          </h2>

          {nameField(name, setName, nameBox)}
          <LeadSearch
            key={round}
            inputId="new-committee-lead"
            leads={leads}
            people={people}
            onAdd={(p) => setLeads((ls) => [...ls, p])}
            onRemove={(m) => setLeads((ls) => ls.filter((l) => l.id !== m))}
          />

          {error && (
            <p role="alert" className={errorBox}>
              {error}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={close} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" disabled={pending || !name.trim()} className={primaryButton}>
            {pending ? <Spinner /> : "Add"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
