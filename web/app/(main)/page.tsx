import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import HomeFeed from "../feed";
import { BrandMark } from "../page-header";
import SignedOut from "../signed-out";
import { PageSuspense } from "../spinner";
import { pageTitle } from "../ui";
import RoleBadge from "../role-badge";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <PageSuspense>
      <HomeContent searchParams={searchParams} />
    </PageSuspense>
  );
}

async function HomeContent({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const viewer = await getViewer();

  if (!viewer) {
    return (
      <div className="flex flex-1 flex-col">
        <header className="relative isolate flex flex-1 flex-col items-center justify-center py-12 text-center">
          <BrandMark size={72} />
          <div className="relative mt-6">
            <div aria-hidden="true" className="halftone pointer-events-none absolute -right-10 -top-28 -z-10 h-56 w-64" />
            <h1 className="font-display text-[36px] font-semibold leading-tight text-heading">
              Kappa Theta Pi
            </h1>
          </div>
          <p className="mt-2 max-w-xs text-muted">
            UChicago&apos;s premier professional technology fraternity.
          </p>
        </header>
        <SignedOut />
      </div>
    );
  }

  if (viewer.needsProfile) redirect("/welcome");

  const firstName = viewer.name.split(" ")[0];
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className={pageTitle}>{firstName ? `Hi, ${firstName}` : "Welcome"}</h1>
        <RoleBadge role={viewer.type} />
        {viewer.role === "lead" && <RoleBadge role="lead" />}
      </div>
      <HomeFeed viewer={viewer} tab={(await searchParams).tab === "all" ? "all" : undefined} />
    </>
  );
}
