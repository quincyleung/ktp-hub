import { redirect } from "next/navigation";
import { GUEST_PROFILE_ID } from "@/lib/guest";
import { getViewer } from "@/lib/viewer";
import { PageSuspense } from "../../spinner";

// "My profile" in the profile-picture menu: opens your own profile page.
export default function MePage() {
  return (
    <PageSuspense>
      <GoToMyProfile />
    </PageSuspense>
  );
}

async function GoToMyProfile(): Promise<React.ReactNode> {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  // Guests' own profile is /people/me (set up first, like a new brother's).
  if (viewer.role === "guest") redirect(viewer.needsProfile ? "/welcome" : `/people/${GUEST_PROFILE_ID}`);
  if (!viewer.memberId) redirect("/");
  redirect(`/people/${viewer.memberId}`);
}
