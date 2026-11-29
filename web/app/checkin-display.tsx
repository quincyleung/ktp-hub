"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { spacedCode } from "@/lib/scan";
import { clockTime, timeAgo } from "@/lib/time";
import Avatar from "./avatar";
import { checkinStatus, deleteCheckin, endCheckin, removePoints, type CheckinStatus } from "./points-actions";
import ShareCode from "./share-code";
import { Spinner } from "./spinner";
import { card, secondaryButton, sectionTitle } from "./ui";

// The screen the board holds up (or shares) at an event: the check-in's QR
// code and its 6 letters, and who's checked in so far, updated every few
// seconds. When the check-in ends, the code is gone and stops working.
export default function CheckinDisplay({
  id,
  canRemove,
  canEnd,
  canDelete = false,
}: {
  id: string;
  canRemove: boolean;
  canEnd: boolean;
  canDelete?: boolean; // the board: delete the whole check-in, like a test
}) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [status, setStatus] = useState<CheckinStatus | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [reload, setReload] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [pending, startTransition] = useTransition();
  const [qr, setQr] = useState<string | null>(null);
  const haveQr = useRef(false); // the code never changes, so fetch its QR once

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      const s = await checkinStatus(id, !haveQr.current).catch(() => null);
      if (!alive) return;
      if (s?.ok && s.qr) {
        haveQr.current = true;
        setQr(s.qr);
      }
      if (s) setStatus(s);
      setNow(new Date());
      timer = setTimeout(load, s?.ok && s.open ? 4000 : 15000);
    }
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, reload]);

  // Keep the screen on while the code is up, where the phone allows it.
  const open = status?.ok && status.open;
  const lock = useRef<WakeLockSentinel | null>(null);
  useEffect(() => {
    if (!open || !("wakeLock" in navigator)) return;
    let released = false;
    const take = () =>
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          if (released) l.release().catch(() => {});
          else lock.current = l;
        })
        .catch(() => {});
    take();
    const again = () => document.visibilityState === "visible" && take();
    document.addEventListener("visibilitychange", again);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", again);
      lock.current?.release().catch(() => {});
    };
  }, [open]);

  if (!status) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-8 w-8 text-accent" />
      </div>
    );
  }
  if (!status.ok) {
    return (
      <p role="alert" className="mt-4 rounded-lg bg-red-500/10 px-3 py-2 text-red-700 dark:text-red-300">
        {status.error}
      </p>
    );
  }

  const ends = new Date(status.endsAt);
  return (
    <>
      {status.open && qr && status.code ? (
        <section className="mt-4 flex flex-col items-center" aria-label="Check-in code">
          <div
            className="aspect-square w-full max-w-80 rounded-3xl bg-white p-5 shadow-sm [&>svg]:h-full [&>svg]:w-full"
            role="img"
            aria-label="QR code to check in"
            // The SVG comes from our own server's QR library, not from anyone's input.
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <p
            className="mt-4 font-mono text-[36px] font-bold tracking-[0.2em]"
            aria-label={`Code ${status.code.split("").join(" ")}`}
          >
            {spacedCode(status.code)}
          </p>
          <p className="mt-2 text-center text-[15px] text-muted">
            Brothers scan this or type the code in Check in. It works until {clockTime(ends)}.
          </p>
          <ShareCode code={status.code} until={clockTime(ends)} />
        </section>
      ) : (
        <p className={`${card} mt-4 text-center font-semibold`}>Check-in closed at {clockTime(ends)}.</p>
      )}

      <section className="mt-8">
        <h2 className={sectionTitle} aria-live="polite">
          Checked in · {status.attendees.length}
        </h2>
        {status.attendees.length === 0 ? (
          <p className="mt-2 text-muted">Nobody yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {status.attendees.map((a) => (
              <Attendee
                key={a.id}
                name={a.name}
                imageUrl={a.imageUrl}
                when={timeAgo(new Date(a.at), now)}
                onRemove={canRemove ? () => removePoints(a.id).then(() => setReload((n) => n + 1)) : null}
              />
            ))}
          </ul>
        )}
      </section>

      {canEnd && status.open && (
        <div className="mt-8">
          {confirmEnd ? (
            <div className={card}>
              <p className="font-semibold">End check-in now? The code stops working right away.</p>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await endCheckin(id);
                    setConfirmEnd(false);
                    setReload((n) => n + 1);
                  })
                }
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 font-semibold text-white transition active:opacity-80 disabled:opacity-60"
              >
                {pending && <Spinner />} End check-in
              </button>
              <button type="button" className={secondaryButton} onClick={() => setConfirmEnd(false)}>
                Keep it open
              </button>
            </div>
          ) : (
            <button type="button" className={secondaryButton} onClick={() => setConfirmEnd(true)}>
              End check-in now
            </button>
          )}
        </div>
      )}

      {canDelete && (
        <div className="mt-8">
          {confirmDelete ? (
            <div className={card}>
              <p className="font-semibold">Delete this check-in?</p>
              <p className="mt-1 text-[15px] text-muted">
                It comes off the list
                {status.attendees.length > 0 &&
                  `, and the ${status.attendees.length} ${
                    status.attendees.length === 1 ? "brother who checked in loses" : "brothers who checked in lose"
                  } its points`}
                . This can&apos;t be undone.
              </p>
              {deleteError && (
                <p role="alert" className="mt-2 text-[15px] text-red-700 dark:text-red-300">
                  {deleteError}
                </p>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const r = await deleteCheckin(id);
                    if (r.ok) router.replace("/points");
                    else setDeleteError(r.error);
                  })
                }
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 font-semibold text-white transition active:opacity-80 disabled:opacity-60"
              >
                {pending && <Spinner />} Delete check-in
              </button>
              <button type="button" className={secondaryButton} onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="h-11 font-semibold text-red-600 dark:text-red-400"
            >
              Delete check-in
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Attendee({
  name,
  imageUrl,
  when,
  onRemove,
}: {
  name: string;
  imageUrl: string | null;
  when: string;
  onRemove: (() => Promise<unknown>) | null;
}) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar name={name} imageUrl={imageUrl} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block text-sm text-muted">{when}</span>
      </span>
      {onRemove &&
        (confirm ? (
          <span className="flex shrink-0 gap-1">
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(async () => void (await onRemove()))}
              className="h-9 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {pending ? <Spinner className="h-4 w-4" /> : "Remove"}
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="h-9 rounded-lg px-2 text-sm font-semibold text-muted">
              Cancel
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            aria-label={`Remove ${name}'s check-in`}
            className="h-9 shrink-0 rounded-lg px-3 text-sm font-semibold text-red-600 dark:text-red-400"
          >
            Remove
          </button>
        ))}
    </li>
  );
}
