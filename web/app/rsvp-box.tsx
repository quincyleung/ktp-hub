"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { RsvpSummary } from "@/lib/rsvp";
import { CheckIcon, XIcon } from "./icons";
import PeopleStack from "./people-stack";
import { setRsvp } from "./rsvp-actions";

const choice = (on: boolean) =>
  `inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border font-semibold transition active:opacity-80 disabled:opacity-60 ${
    on ? "border-navy bg-navy text-white" : "border-line bg-background"
  }`;

// Going / Can't go for one event, and who's going. Tapping your answer again
// takes it back. The board and committee leads also see who can't go.
export default function RsvpBox({
  eventId,
  rsvp,
  isGuest,
}: {
  eventId: string;
  rsvp: RsvpSummary;
  isGuest: boolean;
}) {
  const [shown, answer] = useOptimistic(rsvp, (r: RsvpSummary, mine: boolean | null) => ({
    ...r,
    going: r.going - (r.mine === true ? 1 : 0) + (mine === true ? 1 : 0),
    mine,
  }));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function choose(next: boolean) {
    const value = shown.mine === next ? null : next; // tap again to take it back
    setError(null);
    startTransition(async () => {
      answer(value);
      const r = await setRsvp(eventId, value);
      if (!r.ok) setError(r.error);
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
      <p className="mt-2 text-sm text-muted">
        {shown.going === 0 ? "Nobody's said they're going yet." : `${shown.going} going.`}
        {shown.mine !== null && " Tap your answer again to take it back."}
        {isGuest && " As a guest, your answer only counts for you."}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {shown.goingPeople.length > 0 && (
        <PeopleStack title={`See who's going (${shown.goingPeople.length})`} people={shown.goingPeople} />
      )}
      {shown.cantGo && shown.cantGo.length > 0 && (
        <PeopleStack
          title={`Can't go (${shown.cantGo.length})`}
          people={shown.cantGo}
          note="Only the board and committee leads see who can't go."
        />
      )}
    </div>
  );
}
