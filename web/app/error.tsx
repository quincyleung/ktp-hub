"use client";

import ErrorView from "./error-view";

// Outside the app's tabs (welcome, sign-in): a page that broke.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-[env(safe-area-inset-top)]">
      <ErrorView error={error} retry={retry} />
    </main>
  );
}
