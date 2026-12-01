import { BrandMark } from "./page-header";
import { pageTitle } from "./ui";

/**
 * Fills the space between the top bar and the tab bar, so what's in it can be
 * centered there: the screen, less the top bar (3.5rem; 4rem on a laptop), the
 * page's padding and the tab bar's room (7.25rem; 6.5rem on a laptop, which
 * has no tab bar).
 */
export const fillScreen =
  "flex min-h-[calc(100dvh_-_10.75rem_-_1px_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] flex-col justify-center lg:min-h-[calc(100dvh_-_10.5rem_-_1px)]";

/**
 * A whole page that couldn't show what was asked for (not found, or something
 * broke): the chapter's mark, a title, one line, and a way on.
 */
export default function StatePage({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <section className={`${fillScreen} flex-1 items-center py-6 text-center animate-page-in motion-reduce:animate-none`}>
      <BrandMark size={56} />
      <h1 className={`${pageTitle} mt-5`}>{title}</h1>
      <p className="mt-2 max-w-xs text-muted">{children}</p>
      <div className="mt-2 flex w-full max-w-xs flex-col">{actions}</div>
    </section>
  );
}
