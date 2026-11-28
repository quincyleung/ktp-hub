"use client";

import { useEffect, useRef, useState } from "react";
import type { Photo } from "@/lib/post-extras";
import { ChevronLeft, ChevronRight, XIcon } from "./icons";

// A post's photos: one big, or a grid of up to 4. Tapping one opens it full
// screen, where you can flip through the rest.
export default function PhotoGrid({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  if (photos.length === 0) return null;
  const n = photos.length;
  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + n) % n));

  return (
    <>
      <div
        className={`mt-3 grid gap-1 overflow-hidden rounded-xl ${
          n === 1
            ? ""
            : n === 2
              ? "aspect-[2/1] grid-cols-2"
              : n === 3
                ? "aspect-[4/3] grid-cols-2 grid-rows-2"
                : "aspect-square grid-cols-2 grid-rows-2"
        }`}
      >
        {photos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Open photo ${i + 1} of ${n}`}
            className={`relative block overflow-hidden bg-line ${n === 3 && i === 0 ? "row-span-2" : ""}`}
          >
            {/* Signed links from Storage that expire, so a plain img (no image optimizer). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.url}
              alt=""
              loading="lazy"
              className={n === 1 ? "block max-h-[28rem] w-full object-cover" : "absolute inset-0 h-full w-full object-cover"}
            />
          </button>
        ))}
      </div>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
        aria-label="Photo"
      >
        {open !== null && (
          <div className="flex h-full flex-col" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
            <div className="flex items-center justify-between px-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
              <span className="px-3 text-[15px] font-semibold">{n > 1 ? `${open + 1} of ${n}` : ""}</span>
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label="Close"
                className="flex h-11 w-11 items-center justify-center rounded-full"
              >
                <XIcon />
              </button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photos[open].url} alt={photos[open].name} className="max-h-full max-w-full object-contain" />
              {n > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous photo"
                    className="absolute left-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50"
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next photo"
                    className="absolute right-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/50"
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
            <div className="h-[max(1rem,env(safe-area-inset-bottom))]" />
          </div>
        )}
      </dialog>
    </>
  );
}
