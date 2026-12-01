"use client";

import { useOptimistic, useState, useTransition } from "react";
import { MAX_REASON, type RsvpSummary } from "@/lib/rsvp";
import { CheckIcon, XIcon } from "./icons";
import PeopleStack from "./people-stack";
import { setRsvp } from "./rsvp-actions";
import { errorText } from "./ui";

const choice = (on: boolean) =>
  `inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border font-semibold transition active:opacity-80 disabled:opacity-60 ${
    on ? "border-navy bg-navy text-white" : "border-line bg-surface"
  }`;

// Going / Can't go for one event, and who's going. Tapping your answer again
// takes it back. Can't go opens a one-line "Why?" (optional), so the board has
// every reason in one place. The board and committee leads see who can't go, and why.
export default function RsvpBox({
  eventId,
  rsvp,
}: {
  eventId: string;
  rsvp: RsvpSummary;
}) {
  type Answer = { mine: boolean | null; reason: string | null };
  const [shown, answer] = useOptimistic(rsvp, (r: RsvpSummary, a: Answer) => ({
    ...r,
    going: r.going - (r.mine === true ? 1 : 0) + (a.mine === true ? 1 : 0),
    mine: a.mine,
    myReason: a.reason,
  }));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(rsvp.myReason ?? "");
  const [editing, setEditing] = useState(false);

  function choose(next: boolean) {
    const value = shown.mine === next ? null : next; // tap again to take it back
    setError(null);
    setDraft("");
    setEditing(false);
    startTransition(async () => {
      answer({ mine: value, reason: null });
      const r = await setRsvp(eventId, value);
      if (!r.ok) setError(r.error);
    });
  }

  function saveReason(e: React.FormEvent) {
    e.preventDefault();
    const reason = draft.trim();
    setError(null);
    startTransition(async () => {
      answer({ mine: false, reason: reason || null });
      const r = await setRsvp(eventId, false, reason);
      if (r.ok) setEditing(false);
      else setError(r.error);
    });
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="RSVP">
        <button
          type="button"
          onClick={() => choose(true)}
          disabled={pending}
          aria-pressed={shown.mine === true}
          className={choice(shown.mine === true)}
        >
          <CheckIcon className="h-5 w-5" /> Going
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          disabled={pending}
          aria-pressed={shown.mine === false}
          className={choice(shown.mine === false)}
        >
          <XIcon className="h-5 w-5" /> Can&apos;t go
        </button>
      </div>
      {shown.mine === false &&
        (shown.myReason && !editing ? (
          <p className="mt-2 text-sm text-muted">
            Your reason: <span className="break-words text-foreground">{shown.myReason}</span> ·{" "}
            <button
              type="button"
              onClick={() => {
                setDraft(shown.myReason ?? "");
                setEditing(true);
              }}
              className="font-semibold text-accent"
            >
              Edit
            </button>
          </p>
        ) : (
          <form onSubmit={saveReason} className="mt-2">
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={MAX_REASON}
                placeholder="Why? Like sick, or out of town"
                aria-label="Why you can't go (optional)"
                enterKeyHint="done"
                className="h-11 min-w-0 flex-1 rounded-xl border border-control bg-surface px-3 text-[17px] outline-none placeholder:text-muted focus:border-accent focus:ring-[0.5px] focus:ring-accent"
              />
              <button
                type="submit"
                disabled={pending || !draft.trim()}
                className="h-11 shrink-0 rounded-xl bg-navy px-4 font-semibold text-white transition active:opacity-80 disabled:opacity-50"
              >
                Save
              </button>
            </div>
            <p className="mt-1 text-[13px] text-muted">Optional. Only the board and committee leads see it.</p>
          </form>
        ))}
      <p className="mt-2 text-sm text-muted">
        {shown.going === 0 ? "Nobody's said they're going yet." : `${shown.going} going.`}
      </p>
      {error && (
        <p role="alert" className={`mt-1 ${errorText}`}>
          {error}
        </p>
      )}
      {shown.goingPeople.length > 0 && (
        <PeopleStack
          title={`See who's going (${shown.goingPeople.length})`}
          heading={`Going (${shown.goingPeople.length})`}
          people={shown.goingPeople}
        />
      )}
      {shown.cantGo && shown.cantGo.length > 0 && (
        <PeopleStack
          title={`Can't go (${shown.cantGo.length})`}
          heading={`Can't go (${shown.cantGo.length})`}
          people={shown.cantGo}
          note="Only the board and committee leads see who can't go."
        />
      )}
    </div>
  );
}
