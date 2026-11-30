"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Profile } from "@/lib/people";
import { splitList } from "@/lib/profile-fields";
import PhotoPicker from "./photo-picker";
import { updateProfile } from "./profile-actions";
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
import { Spinner } from "./spinner";
import { primaryButton, secondaryButton } from "./ui";

export default function ProfileForm({ profile, years }: { profile: Profile; years: string[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError(null);
    startTransition(async () => {
      const r = await updateProfile(data);
      if (r.ok) router.push(`/people/${r.id}`);
      else setError(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <div>
        <p className="mb-2 font-semibold">Photo</p>
        <PhotoPicker name={profile.name} onBusyChange={setUploading} />
      </div>
      <PronounsField defaultValue={profile.pronouns} />
      <GradYearSelect years={years} defaultValue={profile.year} />
      <ListInputs
        name="major"
        label="Major"
        noun="major"
        initial={splitList(profile.major)}
        required
        placeholder="e.g. Computer Science, or Undeclared"
        addFirst="Add a major"
        addMore="Add another major"
      />
      <ListInputs
        name="minor"
        label="Minor"
        noun="minor"
        initial={splitList(profile.minor)}
        placeholder="e.g. Economics"
        addFirst="Add a minor"
        addMore="Add another minor"
      />
      <HometownField defaultValue={profile.hometown} />
      <PledgeClassField defaultValue={profile.pledgeClass} />
      <LinkedInField defaultValue={profile.linkedin} />
      <PhoneField defaultValue={profile.phone} />
      <InstagramField defaultValue={profile.instagram} />
      <InterestsField defaultValue={profile.interests} />
      <AboutField defaultValue={profile.about} />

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
            "Save profile"
          )}
        </button>
        <button type="button" className={secondaryButton} disabled={pending} onClick={() => router.back()}>
          Cancel
        </button>
      </div>
    </form>
  );
}
