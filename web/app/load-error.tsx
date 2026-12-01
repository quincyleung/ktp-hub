"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Spinner } from "./spinner";
import { errorBox } from "./ui";

/** Part of a page didn't load: says what, with Try again (loads the page's data again). */
export default function LoadError({ children, className = "mt-4" }: { children: React.ReactNode; className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert" className={`${errorBox} flex items-center justify-between gap-3 ${className}`}>
      <span className="min-w-0">{children}</span>
      <button
        type="button"
        onClick={() => startTransition(() => router.refresh())}
        disabled={pending}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 font-semibold transition active:opacity-70 disabled:opacity-60"
      >
        {pending && <Spinner className="h-4 w-4" />}
        Try again
      </button>
    </div>
  );
}
