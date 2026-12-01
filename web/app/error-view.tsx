"use client";

import Link from "next/link";
import { useEffect } from "react";
import StatePage from "./state-page";
import { primaryButton, secondaryButton } from "./ui";

/** A page that broke while loading (often a dropped connection): Try again, or go home. */
export default function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatePage
      title="Something went wrong"
      actions={
        <>
          <button type="button" onClick={() => retry()} className={primaryButton}>
            Try again
          </button>
          <Link href="/" className={secondaryButton}>
            Go home
          </Link>
        </>
      }
    >
      This page didn&apos;t load. Check your connection and try again.
    </StatePage>
  );
}
