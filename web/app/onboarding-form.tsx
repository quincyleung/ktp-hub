"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import BackButton from "./back-button";
import NotificationsStep, { shouldAskForPush } from "./notifications-step";
import { BrandMark } from "./page-header";
import PhotoPicker from "./photo-picker";
import { saveOnboardingStep } from "./profile-actions";
import {
  AboutField,
  GradYearSelect,
  HometownField,
  InstagramField,
  InterestsField,
  LinkedInField,
  NameField,
  ListInputs,
  PhoneField,
  PledgeClassField,
  PronounsField,
} from "./profile-fields";
import { usePush } from "./push-setup";
import { Spinner } from "./spinner";
import { errorBox, eyebrow, pageTitle, primaryButton } from "./ui";

// The rest of the profile, filled in from the roster where it has it.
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

// Steps 1 to 3 are the profile (saved one step at a time, see
// saveOnboardingStep); then notifications.
type Step = 1 | 2 | 3 | "notifications";

// Boxes you have to fill in (year and major) have a green star.
const HEADINGS: Record<1 | 2 | 3, { title: (first: string) => string; text?: string }> = {
  1: {
    title: (first) => (first ? `Hi ${first}, set up your profile` : "Set up your profile"),
    text: "A few details so brothers know who you are.",
  },
  2: { title: () => "A bit more about you" },
  3: { title: () => "Beyond the resume" },
};

// Back goes one step back, with everything still filled in: every step's
// form stays on the page, hidden when it isn't the current one.
export default function OnboardingForm({
  name,
  firstName,
  years,
  year,
  majors,
  minors,
  more,
  askName = false,
}: {
  name: string;
  firstName: string;
  years: string[];
  year: string | null;
  majors: string[];
  minors: string[];
  more: MoreAnswers;
  askName?: boolean; // guests aren't on the roster, so they give their name
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  // Checked now, so by the time they finish we know whether this phone can get notifications.
  const push = usePush();
  const [step, setStep] = useState<Step>(1);

  function go(next: Step) {
    setError(null);
    setStep(next);
    window.scrollTo(0, 0);
  }

  function submit(n: 1 | 2 | 3) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      setError(null);
      startTransition(async () => {
        const r = await saveOnboardingStep(n, data);
        if (!r.ok) setError(r.error);
        else if (n < 3) go((n + 1) as 2 | 3);
        else if (shouldAskForPush(push)) go("notifications");
        else router.replace("/");
      });
    };
  }

  // The parts every step's form ends with.
  function footer(n: 1 | 2 | 3) {
    const busy = pending || (n === 1 && uploading);
    return (
      <>
        {step === n && error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        <div>
          <button type="submit" className={primaryButton} disabled={busy}>
            {busy ? (
              <>
                <Spinner /> {pending ? "Saving…" : "Uploading photo…"}
              </>
            ) : (
              "Continue"
            )}
          </button>
        </div>
      </>
    );
  }

  const heading = step === "notifications" ? null : HEADINGS[step];

  return (
    <>
      <header className="relative isolate">
        <div aria-hidden="true" className="halftone pointer-events-none absolute -right-6 -top-14 -z-10 h-56 w-64" />
        {step !== 1 && (
          <div>
            <BackButton onClick={() => go(step === "notifications" ? 3 : ((step - 1) as 1 | 2))} />
          </div>
        )}
        <BrandMark size={48} />
        <p className={`mt-5 ${eyebrow}`}>Welcome to KTP Hub</p>
        {heading && (
          <>
            <h1 className={`${pageTitle} mt-1`}>{heading.title(firstName)}</h1>
            {heading.text && <p className="mt-2 text-muted">{heading.text}</p>}
          </>
        )}
      </header>

      {step === "notifications" && (
        <div className="mt-1">
          <NotificationsStep push={push} />
        </div>
      )}

      <form onSubmit={submit(1)} hidden={step !== 1} className="mt-6 space-y-6">
        {askName && <NameField defaultValue={name || null} />}
        <div>
          <p className="mb-3 font-semibold">Profile photo</p>
          <PhotoPicker name={name} onBusyChange={setUploading} />
        </div>
        <PronounsField defaultValue={more.pronouns} />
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
        {footer(1)}
      </form>

      <form onSubmit={submit(2)} hidden={step !== 2} className="mt-6 space-y-6">
        <HometownField defaultValue={more.hometown} />
        <PledgeClassField defaultValue={more.pledgeClass} />
        <PhoneField defaultValue={more.phone} />
        <InstagramField defaultValue={more.instagram} />
        <LinkedInField defaultValue={more.linkedin} />
        {footer(2)}
      </form>

      <form onSubmit={submit(3)} hidden={step !== 3} className="mt-6 space-y-6">
        <InterestsField defaultValue={more.interests} />
        <AboutField defaultValue={more.about} />
        {footer(3)}
      </form>
    </>
  );
}
