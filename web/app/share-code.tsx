"use client";

import { useState } from "react";
import { spacedCode } from "@/lib/scan";
import { LinkIcon } from "./icons";

// Sends a check-in's link and letters to the group chat: the phone's share
// sheet where there is one, or copied to paste anywhere else.
// `opens`: set up ahead, when it opens ("Mon, Dec 7, 6:30 PM").
export default function ShareCode({ code, until, opens = null }: { code: string; until: string; opens?: string | null }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = `${window.location.origin}/c/${code}`;
    const when = opens ? `opens ${opens}, until ${until}` : `works until ${until}`;
    const text = `Check in on KTP Hub: tap Check in and type ${spacedCode(code)} (${when}).`;
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return; // they closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Nothing to copy to; the code is on screen to read out.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className="mt-3 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 font-semibold transition active:opacity-80"
    >
      <LinkIcon className="h-5 w-5 text-accent" />
      {copied ? "Copied" : "Share the code"}
    </button>
  );
}
