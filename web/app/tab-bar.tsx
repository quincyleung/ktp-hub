"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarIcon, HomeIcon, PeopleIcon, ScanIcon, TrophyIcon } from "./icons";

export const TABS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/calendar", label: "Calendar", Icon: CalendarIcon },
  { href: "/checkin", label: "Check in", Icon: ScanIcon }, // the round button in the middle
  { href: "/points", label: "Points", Icon: TrophyIcon },
  { href: "/people", label: "People", Icon: PeopleIcon },
];

const NOT_TYPING = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** Does focusing this bring up the keyboard (or the iPhone's picker wheel)? */
function opensKeyboard(el: EventTarget | null): boolean {
  if (el instanceof HTMLInputElement) return !NOT_TYPING.has(el.type);
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable);
}

// While the keyboard is up, iPhones let a bar fixed to the bottom drift up the
// page as you scroll. The keyboard covers the tabs anyway, so tuck them away
// while typing on a phone and bring them back when the field is left.
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const onIn = (e: FocusEvent) => setTyping(opensKeyboard(e.target));
    // Moving straight to the next field keeps them hidden.
    const onOut = (e: FocusEvent) => setTyping(opensKeyboard(e.relatedTarget));
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return typing;
}

/** On a laptop (lg and up): the same tabs, in the top bar. Check in stays the blue one. */
export function HeaderNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-1">
        {TABS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          const look =
            href === "/checkin"
              ? "bg-navy text-white"
              : active
                ? "bg-accent/10 text-accent"
                : "text-muted hover:bg-accent/5 hover:text-foreground";
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold transition-colors ${look}`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

// On a phone or tablet: the tabs along the bottom (on a laptop they're in the top bar).
export default function TabBar() {
  const pathname = usePathname();
  const typing = useTyping();
  return (
    <nav
      aria-label="Main"
      hidden={typing}
      className="fixed inset-x-0 bottom-0 z-20 animate-fade-in border-t border-line bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {TABS.map(({ href, label, Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          if (href === "/checkin") {
            // Check in: a big round button that sits up out of the bar, easy to hit at an event.
            return (
              <li key={href} className="flex justify-center">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className="-mt-5 flex flex-col items-center gap-px transition active:scale-95"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-white shadow-lg ring-4 ring-background">
                    <Icon className="h-7 w-7" />
                  </span>
                  <span className={`text-[13px] leading-4 font-semibold ${active ? "text-accent" : "text-muted"}`}>
                    {label}
                  </span>
                </Link>
              </li>
            );
          }
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex h-16 items-center justify-center"
              >
                {/* The current tab gets a shaded pill behind its icon and label, the
                    same light blue as the app's other tags. Same weight either way, so
                    the word doesn't shift. */}
                <span
                  className={`flex flex-col items-center gap-0.5 rounded-full px-4 py-1.5 text-[13px] leading-4 font-semibold transition-colors ${
                    active ? "bg-accent/10 text-accent" : "text-muted"
                  }`}
                >
                  <Icon className={active ? "h-6 w-6 [stroke-width:2.5]" : "h-6 w-6"} />
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
