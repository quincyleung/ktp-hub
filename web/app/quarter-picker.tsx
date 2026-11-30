"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { quarterLabel } from "@/lib/quarters";
import { ChevronDown } from "./icons";

/**
 * The quarter, as a button that opens the list of quarters, newest first (the
 * phone's own picker). With only one quarter so far, just its name. Switching
 * keeps the tab you're on.
 */
export default function QuarterPicker({
  quarter,
  quarters,
  base = "/points",
}: {
  quarter: string;
  quarters: string[]; // oldest first
  base?: string; // a brother's points page switches between their quarters
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  if (quarters.length < 2) return <span className="text-[15px] font-semibold text-muted">{quarterLabel(quarter)}</span>;
  function pick(q: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("q", q);
    startTransition(() => router.push(`${base}${url.search}`));
  }
  return (
    <span className={`relative inline-flex transition-opacity ${pending ? "opacity-60" : ""}`}>
      <select
        aria-label="Quarter"
        value={quarter}
        onChange={(e) => pick(e.target.value)}
        className="h-9 appearance-none rounded-full border border-line bg-surface pl-4 pr-9 text-[15px] font-semibold text-foreground outline-none focus-visible:border-accent"
      >
        {[...quarters].reverse().map((q) => (
          <option key={q} value={q}>
            {quarterLabel(q)}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
    </span>
  );
}
