"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Spinner } from "./spinner";
import { card, dangerButton, dangerText, errorText, secondaryButton } from "./ui";

// Deleting or ending something always takes two taps, the same way everywhere.

type Result = { ok: true } | { ok: false; error: string };

/**
 * Something big (a post, a check-in): the first tap opens a card right there
 * asking to be sure, with the red button and Cancel. A failure shows in the card.
 */
export function ConfirmAction({
  label,
  question,
  detail,
  yes = label,
  outlined = false,
  onConfirm,
}: {
  label: string; // the first tap, e.g. "Delete post"
  question: string; // "Delete this post?"
  detail?: React.ReactNode; // what happens
  yes?: string; // the red button
  outlined?: boolean; // the first tap as an outlined button (ending a check-in) instead of red words
  onConfirm: () => Promise<Result>;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Focus goes to the card when it opens, so a keyboard or screen reader lands
  // on the question, and back to the first button after Cancel.
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (asking) box.current?.focus();
    else if (opened.current) start.current?.focus();
    opened.current ||= asking;
  }, [asking]);
  if (!asking) {
    return (
      <button
        ref={start}
        type="button"
        onClick={() => setAsking(true)}
        className={outlined ? secondaryButton : `inline-flex h-11 items-center ${dangerText}`}
      >
        {label}
      </button>
    );
  }
  function confirm() {
    setError(null);
    startTransition(async () => {
      const r = await onConfirm();
      if (r.ok) setAsking(false);
      else setError(r.error);
    });
  }
  return (
    <div ref={box} className={`${card} outline-none`} role="group" aria-label={question} tabIndex={-1}>
      <p className="font-semibold">{question}</p>
      {detail && <p className="mt-1 text-[15px] text-muted">{detail}</p>}
      {error && (
        <p role="alert" className={`mt-2 ${errorText}`}>
          {error}
        </p>
      )}
      <button type="button" disabled={pending} onClick={confirm} className={dangerButton}>
        {pending && <Spinner />} {yes}
      </button>
      <button type="button" onClick={() => setAsking(false)} className={secondaryButton}>
        Cancel
      </button>
    </div>
  );
}

/** A list row's Remove: the first tap shows a red Remove and Cancel. */
export function RemoveButton({ label, onRemove }: { label: string; onRemove: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={label}
        className={`h-9 shrink-0 rounded-lg px-3 text-sm ${dangerText}`}
      >
        Remove
      </button>
    );
  }
  return (
    <span className="flex shrink-0 gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => void (await onRemove()))}
        className="h-9 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? <Spinner className="h-4 w-4" /> : "Remove"}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="h-9 rounded-lg px-2 text-sm font-semibold text-muted">
        Cancel
      </button>
    </span>
  );
}
