import { Suspense } from "react";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { getScope } from "@/lib/audience";
import { getPointUpdates } from "@/lib/points-data";
import { getLatestPostAt, getUnreadIds } from "@/lib/posts";
import { quickLinks } from "@/lib/quick-links";
import { getViewer } from "@/lib/viewer";
import { Bell } from "../bell";
import { BrandMark } from "../page-header";
import ProfileMenu from "../profile-menu";
import { PageLoading } from "../spinner";
import LiveRefresh from "../live-refresh";
import PullToRefresh from "../pull-to-refresh";
import TabBar, { HeaderNav } from "../tab-bar";

// Signed in: a top bar (bell and profile) and tabs at the bottom; on a laptop the tabs move into the top bar.
// Signed out: just the page (Home shows the welcome screen, with sign-up or install steps).
export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const { userId } = await auth();
  if (!userId) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
        {children}
      </main>
    );
  }
  return (
    <>
      <header className="sticky top-0 z-20 animate-fade-in border-b border-line bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-md items-center justify-between gap-4 px-4 lg:h-16 lg:max-w-5xl">
          <Link href="/" className="flex items-center gap-2">
            <BrandMark size={30} />
            <span className="font-display text-xl font-semibold text-heading">KTP Hub</span>
          </Link>
          <HeaderNav />
          <div className="flex items-center gap-1">
            <Suspense fallback={<Bell latest={null} />}>
              <BellWithDot />
            </Suspense>
            <Suspense fallback={<ProfileMenu links={[]} />}>
              <ProfileMenuWithLinks />
            </Suspense>
          </div>
        </div>
      </header>
      {/* Room at the bottom for the tab bar (4rem, plus the iPhone's home bar)
          and the Check in button that rises 1.5rem above it, and no more. */}
      {/* A laptop gets a wider column and no tab bar to leave room for. */}
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] lg:max-w-xl lg:pt-10 lg:pb-16">
        {children}
      </main>
      <TabBar />
      <LiveRefresh />
      <PullToRefresh />
    </>
  );
}

// The chapter's quick links; members also get Slack and Messenger.
async function ProfileMenuWithLinks() {
  return <ProfileMenu links={await quickLinks(await getViewer())} />;
}

// The dot is for anything newer than the last visit (posts, reminders, and
// points the board gave you), and for announcements not read yet.
async function BellWithDot() {
  const viewer = await getViewer();
  if (!viewer) return <Bell latest={null} />;
  const scope = await getScope(viewer);
  const [post, points, unreadIds] = await Promise.all([
    getLatestPostAt(scope),
    getPointUpdates(viewer.memberId, 1),
    getUnreadIds(viewer.userId, viewer.email, scope),
  ]);
  const latest = Math.max(post ?? 0, points[0] ? Date.parse(points[0].at) : 0);
  return <Bell latest={latest || null} unreadIds={unreadIds} />;
}
