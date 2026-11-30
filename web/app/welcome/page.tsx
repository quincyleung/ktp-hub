import { redirect } from "next/navigation";
import { getProfile } from "@/lib/people";
import { gradYearOptions, splitList } from "@/lib/profile-fields";
import { getViewer } from "@/lib/viewer";
import OnboardingForm from "../onboarding-form";
import { PageSuspense } from "../spinner";
import { errorBox } from "../ui";

// First sign-in for members: photo, pronouns, graduation year, majors and
// minors; then hometown, pledge class, LinkedIn, phone and Instagram; then
// interests and About me; then notifications.
// Home sends members here until they have a graduation year and a major.
// It sits outside the tabs so it reads as one step, not another page.
export default function WelcomePage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16 pt-[calc(env(safe-area-inset-top)+2.5rem)]">
      <PageSuspense>
        <Welcome />
      </PageSuspense>
    </main>
  );
}

async function Welcome() {
  const viewer = await getViewer();
  if (!viewer?.memberId) redirect("/"); // signed out, or a guest (guests have no profile)
  const profile = await getProfile(viewer.memberId);
  if (!profile) {
    return <p role="alert" className={errorBox}>Your profile couldn&apos;t load. Close and reopen the app to try again.</p>;
  }

  return (
    <OnboardingForm
      name={profile.name}
      firstName={viewer.name.split(" ")[0]}
      years={gradYearOptions(new Date(), profile.year)}
      year={profile.year}
      majors={splitList(profile.major)}
      minors={splitList(profile.minor)}
      more={{
        hometown: profile.hometown,
        pledgeClass: profile.pledgeClass,
        pronouns: profile.pronouns,
        linkedin: profile.linkedin,
        phone: profile.phone,
        instagram: profile.instagram,
        interests: profile.interests,
        about: profile.about,
      }}
    />
  );
}
