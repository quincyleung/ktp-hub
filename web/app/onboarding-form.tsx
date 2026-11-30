"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import BackButton from "./back-button";
import NotificationsStep, { shouldAskForPush } from "./notifications-step";
import { BrandMark } from "./page-header";
import PhotoPicker from "./photo-picker";
import { saveBasics, saveMore } from "./profile-actions";
import {
  AboutField,
  GradYearSelect,
  HometownField,
  InstagramField,
  InterestsField,
  LinkedInField,
  ListInputs,
  PhoneField,
  PledgeClassField,
  PronounsField,
} from "./profile-fields";
import { usePush } from "./push-setup";
import { Spinner } from "./spinner";
import { eyebrow, pageTitle, primaryButton } from "./ui";

// The rest of the profile (anything the roster already has is filled in):
// hometown and pledge class on the first step, the others on the second.
export type MoreAnswers = {
  hometown: string | null;
  pledgeClass: string | null;
  pronouns: string | null;
  linkedin: string | null;
  phone: string | null;
  instagram: string | null;
  interests: string[];
  about: string | null;
};

type Step = "profile" | "more" | "notifications";

// Three steps: photo, year, majors, hometown and pledge class; then pronouns,
// LinkedIn, phone, Instagram, interests and About me (all optional); then
// notifications. Back goes one step back, with everything still filled in.
export default function OnboardingForm({
  name,
  firstName,
  years,
  year,
  majors,
  minors,
  more,
}: {
  name: string;
  firstName: string;
  years: string[];
  year: string | null;
  majors: string[];
  minors: string[];
  more: MoreAnswers;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  // Checked now, so by the time they tap Continue we know whether this phone can get notifications.
  const push = usePush();
  const [step, setStep] = useState<Step>("profile");

  function go(next: Step) {
    setError(null);
    setStep(next);
    window.scrollTo(0, 0);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await saveBasics(data);
      if (r.ok) go("more");
      else setError(r.error);
    });
  }

  function onSubmitMore(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await saveMore(data);
      if (!r.ok) setError(r.error);
      else if (shouldAskForPush(push)) go("notifications");
      else router.replace("/");
    });
  }

  const errorBox = error && (
    <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[15px] text-red-700 dark:text-red-300">
      {error}
    </p>
  );

  return (
    <>
      <header className="relative isolate">
        <div aria-hidden="true" className="halftone pointer-events-none absolute -right-6 -top-14 -z-10 h-56 w-64" />
        {/* One step back, with everything still filled in. */}
        {step !== "profile" && (
          <div>
            <BackButton onClick={() => go(step === "notifications" ? "more" : "profile")} />
          </div>
        )}
        <BrandMark size={48} />
        <p className={`mt-5 ${eyebrow}`}>Welcome to KTP Hub</p>
        {step === "profile" && (
          <>
            <h1 className={`${pageTitle} mt-1`}>Hi {firstName}, set up your profile</h1>
            <p className="mt-2 text-muted">
              A few details so brothers know who you are.
            </p>
          </>
        )}
        {step === "more" && (
          <>
            <h1 className={`${pageTitle} mt-1`}>A bit more about you</h1>
            <p className="mt-2 text-muted">All optional.</p>
          </>
        )}
      </header>
      {step === "notifications" && (
        <div className="mt-1">
          <NotificationsStep push={push} />
        </div>
      )}
      {/* Both forms stay on the page (hidden) on later steps, so Back keeps what they entered. */}
      <form onSubmit={onSubmit} hidden={step !== "profile"} className="mt-6 space-y-6">
        <div>
          <p className="mb-3 font-semibold">Profile photo</p>
          <PhotoPicker name={name} onBusyChange={setUploading} />
        </div>

        <GradYearSelect years={years} defaultValue={year} />

        <ListInputs
          name="major"
          label="Major"
          noun="major"
          initial={majors}
          required
          placeholder="e.g. Computer Science, or Undeclared"
          addFirst="Add a major"
          addMore="Add another major"
        />

        <ListInputs
          name="minor"
          label="Minor"
          noun="minor"
          initial={minors}
          placeholder="e.g. Economics"
          addFirst="Add a minor"
          addMore="Add another minor"
        />

        <HometownField defaultValue={more.hometown} optional />
        <PledgeClassField defaultValue={more.pledgeClass} optional />

        {step === "profile" && errorBox}

        <div>
          <button type="submit" className={primaryButton} disabled={pending || uploading}>
            {pending || uploading ? (
              <>
                <Spinner /> {pending ? "Saving…" : "Uploading photo…"}
              </>
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </form>

      <form onSubmit={onSubmitMore} hidden={step !== "more"} className="mt-6 space-y-6">
        <PronounsField defaultValue={more.pronouns} />
        <LinkedInField defaultValue={more.linkedin} />
        <PhoneField defaultValue={more.phone} />
        <InstagramField defaultValue={more.instagram} />
        <InterestsField defaultValue={more.interests} />
        <AboutField defaultValue={more.about} />

        {step === "more" && errorBox}

        <div>
          <button type="submit" className={primaryButton} disabled={pending}>
            {pending ? (
              <>
                <Spinner /> Saving…
              </>
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </form>
    </>
  );
}
