"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BrandMark } from "./page-header";
import { PushFeedback, type usePush } from "./push-setup";
import { Spinner } from "./spinner";
import { pageTitle, primaryButton } from "./ui";

/** Should new members see the notifications step on this device? */
export function shouldAskForPush(push: ReturnType<typeof usePush>): boolean {
  return push.canPush && (push.status === "ready" || push.status === "checking");
}

// The second step of setting up: asked once, from a tap (an iPhone only shows
// the Allow prompt for a tap). "Not now" moves on; Settings can turn them on later.
export default function NotificationsStep({ push }: { push: ReturnType<typeof usePush> }) {
  const router = useRouter();
  const { status, busy, error, turnOn } = push;

  // Once they're on, or this phone can't or won't (they tapped Don't Allow), go on to Home.
  const finished = status === "on" || status === "blocked" || status === "unsupported";
  useEffect(() => {
    if (finished) router.replace("/");
  }, [finished, router]);

  return (
    <div className="animate-fade-in motion-reduce:animate-none">
      <h1 className={pageTitle}>Don&apos;t miss an event</h1>
      <p className="mt-2 text-muted">
        Turn on notifications to hear when the board posts an event or announcement, plus a reminder an hour
        before events.
      </p>

      {/* What one looks like on the lock screen. */}
      <div aria-hidden="true" className="mt-6 rounded-2xl border border-line bg-surface p-3.5 shadow-card">
        <div className="flex items-start gap-3">
          <BrandMark size={38} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[15px] font-semibold">Chapter meeting moved to 7 PM</span>
              <span className="shrink-0 text-xs text-muted">now</span>
            </div>
            <p className="text-[15px] leading-snug text-muted">Same room as always. See you Sunday!</p>
          </div>
        </div>
      </div>

      <div className="mt-8">
        <button
          type="button"
          onClick={() => void turnOn()}
          disabled={busy !== null || status === "checking" || finished}
          className={primaryButton}
        >
          {busy === "on" || status === "on" ? (
            <>
              <Spinner /> Turning on…
            </>
          ) : (
            "Turn on notifications"
          )}
        </button>
        <button
          type="button"
          onClick={() => router.replace("/")}
          disabled={busy !== null}
          className="mt-2 h-12 w-full font-semibold text-accent disabled:opacity-60"
        >
          Not now
        </button>
        <p className="mt-2 text-center text-[15px] text-muted">You can change this anytime in Settings.</p>
      </div>
      <PushFeedback message={null} error={error} />
    </div>
  );
}
