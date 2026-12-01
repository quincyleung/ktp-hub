"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { forgetDevice } from "./actions";
import { ChevronRight } from "./icons";
import { Spinner } from "./spinner";

const row = "flex w-full items-center justify-between px-4 py-3 text-left font-semibold transition active:opacity-70";

/** Opens the sign-in service's account screen: password, email, signed-in devices, delete account. */
export function AccountRow() {
  const { openUserProfile } = useClerk();
  return (
    <button type="button" className={row} onClick={() => openUserProfile()}>
      <span>
        <span className="block">Password and email</span>
        <span className="block text-sm font-normal text-muted">Also signed-in devices and deleting your account</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
    </button>
  );
}

/**
 * Turns off this phone's notifications, so a signed-out (or handed-down) phone
 * stops getting the chapter's announcements. Gives up after a few seconds
 * rather than hold up signing out.
 */
async function stopNotifications() {
  const stop = async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    await forgetDevice(sub.endpoint); // while still signed in
    await sub.unsubscribe();
  };
  try {
    await Promise.race([stop(), new Promise((done) => setTimeout(done, 4000))]);
  } catch (err) {
    console.error("Turning off notifications at sign-out failed:", err);
  }
}

export function SignOutRow() {
  const { signOut } = useClerk();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      className={`${row} text-red-600 disabled:opacity-60 dark:text-red-400`}
      onClick={async () => {
        setPending(true);
        await stopNotifications();
        await signOut({ redirectUrl: "/" });
      }}
    >
      Sign out
      {pending && <Spinner className="h-5 w-5" />}
    </button>
  );
}
