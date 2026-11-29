"use client";

import { useState, useTransition } from "react";
import { setInactive } from "./points-actions";
import { card } from "./ui";

// Board only, on a brother's points: inactive this quarter takes them off the
// leaderboard, and the 100-point requirement doesn't apply to them.
export default function InactiveToggle({ memberId, name, inactive }: { memberId: string; name: string; inactive: boolean }) {
  const [on, setOn] = useState(inactive);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function toggle() {
    const next = !on;
    setOn(next); // show it right away; undo if saving fails
    setError(null);
    startTransition(async () => {
      const r = await setInactive(memberId, next);
      if (!r.ok) {
        setOn(!next);
        setError(r.error);
      }
    });
  }
  return (
    <div className={`${card} mt-6`}>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Inactive this quarter</span>
          <span className="block text-[15px] text-muted">
            {name} won&apos;t be on the leaderboard, and 100 points isn&apos;t required.
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Inactive this quarter"
          onClick={toggle}
          disabled={pending}
          className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-line"}`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[24px]" : "left-1"}`}
          />
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
