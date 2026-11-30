"use client";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useCallback, useRef, useState } from "react";
import type { QuickLink } from "@/lib/quick-links";
import Avatar from "./avatar";
import { GlobeIcon, InstagramIcon, MessengerIcon, PeopleIcon, SettingsIcon, SlackIcon } from "./icons";
import { useDismiss } from "./use-dismiss";

const item = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-semibold transition-colors hover:bg-background";

// Each quick link as a round KTP-blue icon with a short name, like the
// contact buttons on a profile.
const LOOK: Record<QuickLink["key"], { short: string; Icon: typeof GlobeIcon }> = {
  website: { short: "Website", Icon: GlobeIcon },
  instagram: { short: "Instagram", Icon: InstagramIcon },
  slack: { short: "Slack", Icon: SlackIcon },
  messenger: { short: "Messenger", Icon: MessengerIcon },
};

// On a phone, opens the app (like Slack) instead of its website, and falls back
// to the website if the app doesn't open. On a computer, the website as usual.
function openApp(e: React.MouseEvent, appHref: string, webHref: string) {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  e.preventDefault();
  const fallback = setTimeout(() => {
    document.removeEventListener("visibilitychange", opened);
    window.open(webHref, "_blank", "noopener,noreferrer");
  }, 1500);
  const opened = () => {
    if (document.visibilityState === "hidden") {
      clearTimeout(fallback);
      document.removeEventListener("visibilitychange", opened);
    }
  };
  document.addEventListener("visibilitychange", opened);
  window.location.href = appHref;
}

// The profile picture at the top right opens this, pointing back at it: My
// profile, Settings, and the chapter's quick links (each opens outside the
// app). Sign out, password and email live in Settings.
export default function ProfileMenu({ links }: { links: QuickLink[] }) {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Your account"
        className="flex h-11 w-11 items-center justify-center rounded-full"
      >
        {user ? (
          <Avatar name={user.fullName ?? user.primaryEmailAddress?.emailAddress ?? ""} imageUrl={user.hasImage ? user.imageUrl : null} size={34} />
        ) : (
          <span className="h-[34px] w-[34px] rounded-full bg-surface" />
        )}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-2.5 w-72 origin-top-right rounded-2xl border border-line bg-surface p-1.5 shadow-lg transition duration-150 ease-out starting:scale-90 starting:opacity-0 motion-reduce:transition-none"
        >
          {/* A little point up at the picture it came from. */}
          <span
            aria-hidden="true"
            className="absolute -top-[7px] right-4 h-3 w-3 rotate-45 rounded-tl-[3px] border-l border-t border-line bg-surface"
          />
          <Link role="menuitem" href="/me" onClick={close} className={item}>
            <PeopleIcon className="h-5 w-5 text-muted" /> My profile
          </Link>
          <Link role="menuitem" href="/settings" onClick={close} className={item}>
            <SettingsIcon className="h-5 w-5 text-muted" /> Settings
          </Link>
          {links.length > 0 && (
            <div role="group" aria-labelledby="quick-links" className="mt-1 border-t border-line px-1.5 pb-1 pt-3">
              <p id="quick-links" className="px-1.5 text-[13px] font-semibold text-muted">
                Quick links
              </p>
              <div className="mt-2.5 flex">
                {links.map((l) => {
                  const { short, Icon } = LOOK[l.key];
                  return (
                    <a
                      key={l.key}
                      role="menuitem"
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        close();
                        if (l.appHref) openApp(e, l.appHref, l.href);
                      }}
                      aria-label={l.label}
                      className="flex min-w-0 flex-1 flex-col items-center gap-1 py-1 text-[13px] font-semibold text-accent transition active:opacity-70"
                    >
                      <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
                        <Icon className="h-6 w-6" />
                      </span>
                      <span aria-hidden="true">{short}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
