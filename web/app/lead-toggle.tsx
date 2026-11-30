"use client";

import { useState, useTransition } from "react";
import { setLeadOf } from "./committee-actions";
import { CheckIcon } from "./icons";
import { setCommitteeLead } from "./profile-actions";
import { card } from "./ui";

type Choice = { id: string; name: string; led: boolean };

// Board only, on a brother's profile: make them a committee lead (so they can
// run check-ins), then pick which of this quarter's committees they lead (so
// they can post to it).
export default function LeadToggle({
  memberId,
  isLead,
  committees,
}: {
  memberId: string;
  isLead: boolean;
  committees: Choice[];
}) {
  const [on, setOn] = useState(isLead);
  const [led, setLed] = useState(() => new Set(committees.filter((c) => c.led).map((c) => c.id)));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const next = !on;
    const before = led;
    setOn(next);
    if (!next) setLed(new Set()); // turning it off also ends leading their committees
    setError(null);
    startTransition(async () => {
      const r = await setCommitteeLead(memberId, next);
      if (!r.ok) {
        setOn(!next);
        setLed(before);
        setError(r.error);
      }
    });
  }

  function pick(id: string) {
    const lead = !led.has(id);
    const flip = (s: Set<string>) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    };
    setLed(flip);
    setError(null);
    startTransition(async () => {
      const r = await setLeadOf(id, memberId, lead);
      if (!r.ok) {
        setLed(flip);
        setError(r.error);
      }
    });
  }

  return (
    <div className={`${card} mt-6`}>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 font-semibold">Committee lead</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Committee lead"
          onClick={toggle}
          disabled={pending}
          className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-control"}`}
        >
          <span
            className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[24px]" : "left-1"}`}
          />
        </button>
      </div>
      {on && committees.length > 0 && (
        <div role="group" aria-labelledby={`lead-of-${memberId}`} className="mt-3 border-t border-line pt-3">
          <p id={`lead-of-${memberId}`} className="text-[15px] font-semibold">
            Which committee?
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {committees.map((c) => {
              const picked = led.has(c.id);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={picked}
                    onClick={() => pick(c.id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold transition active:opacity-80 ${
                      picked ? "bg-navy text-white" : "border border-control bg-surface text-foreground"
                    }`}
                  >
                    {picked && <CheckIcon className="h-4 w-4 [stroke-width:3]" />}
                    {c.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
