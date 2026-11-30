"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import BackButton from "./back-button";
import NotificationsStep, { shouldAskForPush } from "./notifications-step";
import { BrandMark } from "./page-header";
import PhotoPicker from "./photo-picker";
import { saveBasics } from "./profile-actions";
import { GradYearSelect, ListInputs } from "./profile-fields";
import { usePush } from "./push-setup";
import { Spinner } from "./spinner";
import { eyebrow, pageTitle, primaryButton } from "./ui";

export default function OnboardingForm({
  name,
  firstName,
  years,
  year,
  majors,
  minors,
}: {
  name: string;
  firstName: string;
  years: string[];
  year: string | null;
  majors: string[];
  minors: string[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  // Checked now, so by the time they tap Continue we know whether this phone can get notifications.
  const push = usePush();
  const [step, setStep] = useState<"profile" | "notifications">("profile");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await saveBasics(data);
      if (!r.ok) setError(r.error);
      else if (shouldAskForPush(push)) {
        setStep("notifications");
        window.scrollTo(0, 0);
      } else router.replace("/");
    });
  }

  return (
    <>
      <header className="relative isolate">
        <div aria-hidden="true" className="halftone pointer-events-none absolute -right-6 -top-14 -z-10 h-56 w-64" />
        {/* From notifications, back to the profile step, with everything still filled in. */}
        {step === "notifications" && (
          <div>
            <BackButton
              onClick={() => {
                setStep("profile");
                window.scrollTo(0, 0);
              }}
            />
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
      </header>
      {step === "notifications" && (
        <div className="mt-1">
          <NotificationsStep push={push} />
        </div>
      )}
      {/* Stays on the page (hidden) during the notifications step, so Back keeps what they entered. */}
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

        {error && (
          <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[15px] text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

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
    </>
  );
}
