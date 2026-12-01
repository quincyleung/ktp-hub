"use client";

import ErrorView from "../error-view";

// Inside the app (the top bar and tabs stay): a page that broke.
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} />;
}
