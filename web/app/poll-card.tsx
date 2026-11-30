"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Poll } from "@/lib/post-extras";
import { CheckIcon, PollIcon } from "./icons";
import { votePoll } from "./post-actions";
import { errorText } from "./ui";

// A poll on an announcement. How many picked each choice (never who) shows
// once you vote, or when you tap See results. Tap a choice to vote; tap another
// to change it, or yours to take it back.
export default function PollCard({ postId, poll }: { postId: string; poll: Poll }) {
  const [shown, vote] = useOptimistic(poll, (p: Poll, choice: string | null) => {
    const options = p.options.map((o) => ({
      ...o,
      votes: o.votes - (o.id === p.myVote ? 1 : 0) + (o.id === choice ? 1 : 0),
    }));
    return { options, total: options.reduce((sum, o) => sum + o.votes, 0), myVote: choice };
  });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const [revealed, setRevealed] = useState(false);

  function choose(choice: string | null) {
    setError(false);
    setRevealed(true); // having voted, the results stay up even if they take it back
    startTransition(async () => {
      vote(choice);
      const { ok } = await votePoll(postId, choice);
      if (!ok) setError(true);
    });
  }

  const voted = shown.myVote !== null;
  const results = voted || revealed;
  return (
    <section className="mt-3 rounded-xl border border-line bg-background p-3" aria-label="Poll">
      <p className="flex items-center gap-1.5 px-1 text-[13px] font-semibold uppercase tracking-[0.1em] text-eyebrow">
        <PollIcon className="h-4 w-4" /> Poll
      </p>
      <ul className="mt-2 space-y-2">
        {shown.options.map((o) => {
          const mine = o.id === shown.myVote;
          const share = shown.total ? Math.round((o.votes / shown.total) * 100) : 0;
          return (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => choose(mine ? null : o.id)}
                disabled={pending}
                aria-pressed={mine}
                className={`relative flex min-h-12 w-full items-center gap-2 overflow-hidden rounded-xl border px-3.5 py-2 text-left transition active:opacity-80 ${
                  mine ? "border-accent" : "border-line"
                }`}
              >
                {results && shown.total > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${mine ? "bg-accent/20" : "bg-surface"}`}
                    style={{ width: `${share}%` }}
                  />
                )}
                <span className="relative min-w-0 flex-1 font-semibold">{o.label}</span>
                {mine && <CheckIcon className="relative h-5 w-5 shrink-0 text-accent" />}
                {results && <span className="relative shrink-0 text-[15px] font-semibold tabular-nums">{share}%</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 px-1 text-sm text-muted">
        {shown.total} {shown.total === 1 ? "vote" : "votes"}
        {!results && (
          <>
            {" · "}
            <button type="button" onClick={() => setRevealed(true)} className="font-semibold text-accent">
              See results
            </button>
          </>
        )}
      </p>
      {error && (
        <p role="alert" className={`mt-1 px-1 ${errorText}`}>
          Your vote didn&apos;t go through. Try again.
        </p>
      )}
    </section>
  );
}
