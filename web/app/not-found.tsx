import Link from "next/link";
import StatePage from "./state-page";
import { primaryButton } from "./ui";

// A link to a page the app doesn't have.
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-[env(safe-area-inset-top)]">
      <StatePage
        title="Page not found"
        actions={
          <Link href="/" className={primaryButton}>
            Go home
          </Link>
        }
      >
        This link doesn&apos;t go anywhere in KTP Hub.
      </StatePage>
    </main>
  );
}
