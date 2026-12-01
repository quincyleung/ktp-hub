import Link from "next/link";
import StatePage from "../state-page";
import { primaryButton } from "../ui";

// A post, person or check-in that isn't there (deleted, or a wrong link).
export default function NotFound() {
  return (
    <StatePage
      title="Not found"
      actions={
        <Link href="/" className={primaryButton}>
          Go home
        </Link>
      }
    >
      It may have been deleted, or the link is wrong.
    </StatePage>
  );
}
