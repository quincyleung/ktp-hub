import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { audienceOptions } from "@/lib/audience";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../back-button";
import PostForm from "../../post-form";
import { pageTitle } from "../../ui";
import { PageSuspense } from "../../spinner";

export const metadata: Metadata = { title: "New announcement · KTP Hub" };

// The + button next to Announcements on Home opens this. The board can post to
// anyone; committee leads only to the committees they lead.
export default function NewPostPage() {
  return (
    <PageSuspense>
      <BackButton />
      <h1 className={pageTitle}>New announcement</h1>
      <NewPost />
    </PageSuspense>
  );
}

async function NewPost() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const audiences = await audienceOptions(viewer);
  if (audiences.length === 0) {
    return (
      <p className="mt-4">
        Only the board and committee leads can post. Leads: ask the board to add you as your committee&apos;s lead on
        the Committees page.
      </p>
    );
  }
  return <PostForm audiences={audiences} />;
}
