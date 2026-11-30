"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Spinner } from "./spinner";
import { dangerButton, dangerText, errorText, secondaryButton } from "./ui";

// Deleting or ending something always takes two taps, the same way everywhere.

type Result = { ok: true } | { ok: false; error: string };

/**
 * Something big (a post, a check-in): the first tap pops up a box asking to be
 * sure, with Cancel and the red button. A failure shows in the box.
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
  const dialog = useRef<HTMLDialogElement>(null);
  const questionId = useId();

  // A modal dialog: focus moves into it, and back to the first button when it closes.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (asking && !d.open) d.showModal();
    if (!asking && d.open) d.close();
  }, [asking]);

  function close() {
    if (pending) return;
    setAsking(false);
    setError(null);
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
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className={outlined ? secondaryButton : `inline-flex h-11 items-center ${dangerText}`}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={questionId}
        onCancel={(e) => {
          e.preventDefault(); // Escape: the same as Cancel (not while it's working)
          close();
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-5 text-foreground shadow-2xl transition duration-200 ease-out backdrop:bg-black/40 starting:scale-95 starting:opacity-0"
      >
        <h2 id={questionId} className="text-center text-[17px] font-semibold">
          {question}
        </h2>
        {detail && <p className="mt-1 text-center text-[15px] text-muted">{detail}</p>}
        {error && (
          <p role="alert" className={`mt-2 text-center ${errorText}`}>
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={close} disabled={pending} className={secondaryButton}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={confirm} className={dangerButton}>
            {pending ? <Spinner /> : yes}
          </button>
        </div>
      </dialog>
    </>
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
