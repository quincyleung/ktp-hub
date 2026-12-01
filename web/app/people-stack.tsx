"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { RsvpPerson } from "@/lib/rsvp";
import Avatar from "./avatar";
import { XIcon } from "./icons";

// A row of up to 5 faces and "See who's going (12)". Tapping it opens the
// whole list in a pop-up (a sheet from the bottom on a phone), so a long list
// doesn't stretch the page.

/** How long the sheet takes to slide up or down (the duration-500 below). */
const SLIDE_MS = 500;

export default function PeopleStack({
  title,
  heading,
  people,
  note,
}: {
  title: string; // the link: "See who's going (12)"
  heading: string; // the pop-up's title: "Going (12)"
  people: RsvpPerson[];
  note?: string;
}) {
  const [open, setOpen] = useState(false); // the dialog is showing
  const [up, setUp] = useState(false); // the sheet has slid up (false while it slides in and out)
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const headingId = useId();

  // A modal dialog: focus moves into it, and back to the link when it closes.
  // It opens below the screen, then slides up on the next frame.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setUp(true));
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => () => clearTimeout(closing.current), []);

  // Slides down, then closes.
  function close() {
    if (!up) return;
    setUp(false);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    closing.current = setTimeout(() => setOpen(false), still ? 0 : SLIDE_MS);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex items-center gap-2 text-left">
        <span className="flex -space-x-2">
          {people.slice(0, 5).map((p) => (
            <span key={p.id} className="rounded-full ring-2 ring-surface">
              <Avatar name={p.name} imageUrl={p.imageUrl} size={28} />
            </span>
          ))}
        </span>
        <span className="text-sm font-semibold text-accent">{title}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={headingId}
        onCancel={(e) => {
          e.preventDefault(); // Escape: slide down like the other ways out
          close();
        }}
        onClose={() => {
          setUp(false);
          setOpen(false);
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
        className={`mx-0 mt-auto mb-0 w-full max-w-none overflow-hidden rounded-t-2xl bg-surface p-0 text-foreground shadow-2xl transition-[translate,scale,opacity] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] backdrop:bg-black/40 backdrop:transition-opacity backdrop:duration-500 motion-reduce:transition-none motion-reduce:backdrop:transition-none lg:m-auto lg:w-[calc(100%-2rem)] lg:max-w-sm lg:rounded-2xl lg:translate-y-0 ${
          up ? "translate-y-0 lg:scale-100 lg:opacity-100" : "translate-y-full backdrop:opacity-0 lg:scale-95 lg:opacity-0"
        }`}
      >
        <div className="flex max-h-[75svh] flex-col pb-[env(safe-area-inset-bottom)] lg:max-h-[70svh] lg:pb-0">
          <div className="flex items-center justify-between gap-3 border-b border-line py-2 pl-5 pr-2">
            <h2 id={headingId} className="text-[17px] font-semibold">
              {heading}
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition active:opacity-60"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
          <ul className="space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
            {people.map((p) => (
              <li key={p.id} className="flex items-start gap-3 text-[15px]">
                <Avatar name={p.name} imageUrl={p.imageUrl} size={36} />
                <span className="min-w-0 pt-1">
                  <span className="block truncate">{p.name}</span>
                  {/* Why they can't go, when they said. */}
                  {p.reason && <span className="block break-words text-sm text-muted">{p.reason}</span>}
                </span>
              </li>
            ))}
          </ul>
          {note && <p className="border-t border-line px-5 py-3 text-[13px] text-muted">{note}</p>}
        </div>
      </dialog>
    </>
  );
}
