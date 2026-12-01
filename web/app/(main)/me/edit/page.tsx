import { redirect } from "next/navigation";
import { getGuestProfileRow, guestProfile } from "@/lib/guest";
import { getProfile } from "@/lib/people";
import { gradYearOptions } from "@/lib/profile-fields";
import { getViewer } from "@/lib/viewer";
import BackButton from "../../../back-button";
import ProfileForm from "../../../profile-form";
import { pageTitle } from "../../../ui";
import { PageSuspense } from "../../../spinner";
import LoadError from "../../../load-error";

export default function EditProfilePage() {
  return (
    <PageSuspense label="Loading your profile">
      <BackButton />
      <h1 className={pageTitle}>Edit your profile</h1>
      <EditProfile />
    </PageSuspense>
  );
}

async function EditProfile() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  if (viewer.role === "guest") {
    const { row } = await getGuestProfileRow(viewer.userId);
    if (!row) redirect("/welcome");
    const mine = guestProfile(row, viewer.email);
    return <ProfileForm profile={mine} years={gradYearOptions(new Date(), mine.year)} askName />;
  }
  if (!viewer.memberId) redirect("/");
  const profile = await getProfile(viewer.memberId);
  if (!profile) {
    return <LoadError className="mt-4">Your profile couldn&apos;t load.</LoadError>;
  }
  return <ProfileForm profile={profile} years={gradYearOptions(new Date(), profile.year)} />;
}
