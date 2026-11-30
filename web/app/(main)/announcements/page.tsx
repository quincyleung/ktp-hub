import { redirect } from "next/navigation";
import { getScope } from "@/lib/audience";
import { getExtras, NO_EXTRAS } from "@/lib/post-extras";
import { getUnread, getUpdates } from "@/lib/posts";
import { getViewer } from "@/lib/viewer";
import AnnouncementsView from "../../announcements-view";
import BackButton from "../../back-button";
import { AnnouncementCard } from "../../feed";
import PageHeader from "../../page-header";
import { PageSuspense } from "../../spinner";
import { errorBox } from "../../ui";

// Every announcement they can see, newest first: All, Unread or Liked.
// Home shows the newest few and links here.
export default function AnnouncementsPage() {
  return (
    <PageSuspense label="Loading announcements">
      <BackButton />
      <PageHeader title="Announcements" />
      <AnnouncementsContent />
    </PageSuspense>
  );
}

async function AnnouncementsContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const { now, updates, failed } = await getUpdates(viewer.userId, await getScope(viewer));
  const announcements = updates.filter((u) => u.kind === "announcement");
  const [extras, unread] = await Promise.all([
    getExtras(announcements, viewer.userId, { fileLinks: false }),
    getUnread(viewer.userId, viewer.email, announcements, now),
  ]);
  return (
    <>
      {failed && (
        <p role="alert" className={`mt-4 ${errorBox}`}>
          Announcements couldn&apos;t load. Close and reopen the app to try again.
        </p>
      )}
      <AnnouncementsView
        items={announcements.map((p) => ({
          id: p.id,
          unread: unread.has(p.id),
          liked: p.liked,
          card: <AnnouncementCard post={p} extras={extras.get(p.id) ?? NO_EXTRAS} now={now} unread={unread.has(p.id)} />,
        }))}
      />
    </>
  );
}
