"use client";

import { useState } from "react";
import { formatPhone, MAX_LIST, MAX_NAME } from "@/lib/profile-fields";
import { ChevronRight, XIcon } from "./icons";
import { field } from "./ui";

// Marks a box you have to fill in, in the site's green. Screen readers hear
// "required" from the box itself, so the star is hidden from them.
const RequiredMark = () => (
  <span aria-hidden="true" className="text-[17.5px] text-eyebrow">
    *
  </span>
);

export function GradYearSelect({ years, defaultValue }: { years: string[]; defaultValue: string | null }) {
  const current = defaultValue?.trim() ?? "";
  return (
    <label className="block">
      <span className="font-semibold">Graduation year</span>
      <RequiredMark />
      <span className="relative mt-1 block">
        <select
          name="year"
          required
          defaultValue={years.includes(current) ? current : ""}
          className={`${field} appearance-none pr-10`}
        >
          <option value="" disabled>
            Choose your year
          </option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <ChevronRight className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 rotate-90 text-muted" />
      </span>
    </label>
  );
}

type Item = { id: number; value: string; isNew: boolean };

// One box per major (or minor), with "+ Add another" for double majors.
export function ListInputs({
  name,
  label,
  noun,
  initial,
  required = false,
  placeholder,
  addFirst,
  addMore,
}: {
  name: string;
  label: string;
  noun: string; // "major", for "Remove major 2"
  initial: string[];
  required?: boolean;
  placeholder?: string;
  addFirst: string;
  addMore: string;
}) {
  const [items, setItems] = useState<Item[]>(() => {
    const start = initial.map((value, id) => ({ id, value, isNew: false }));
    return start.length > 0 || !required ? start : [{ id: 0, value: "", isNew: false }];
  });

  const add = () =>
    setItems((xs) => [...xs, { id: Math.max(-1, ...xs.map((x) => x.id)) + 1, value: "", isNew: true }]);
  const remove = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const change = (id: number, value: string) =>
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, value } : x)));

  return (
    <fieldset>
      <legend className="font-semibold">
        {label}
        {required && <RequiredMark />}
      </legend>
      {items.map((item, i) => (
        <div key={item.id} className="mt-1 flex gap-2">
          <input
            name={name}
            value={item.value}
            onChange={(e) => change(item.id, e.target.value)}
            aria-label={items.length > 1 ? `${noun} ${i + 1}` : noun}
            placeholder={i === 0 ? placeholder : undefined}
            required={required && i === 0}
            maxLength={MAX_NAME}
            autoCapitalize="words"
            // Only boxes added with the button take focus, not the first one on page load.
            autoFocus={item.isNew}
            className={field}
          />
          {(!required || i > 0) && (
            <button
              type="button"
              onClick={() => remove(item.id)}
              aria-label={`Remove ${noun} ${i + 1}`}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted transition active:opacity-70"
            >
              <XIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      ))}
      {items.length < MAX_LIST && (
        <button type="button" onClick={add} className="mt-1 inline-flex h-11 items-center gap-1 font-semibold text-accent">
          + {items.length === 0 ? addFirst : addMore}
        </button>
      )}
    </fieldset>
  );
}

// The rest of the profile's boxes, shared by Edit profile and onboarding.

export function TextField({
  name,
  label,
  defaultValue,
  placeholder,
  maxLength,
}: {
  name: string;
  label: string;
  defaultValue: string | null;
  placeholder?: string;
  maxLength: number;
}) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <input
        name={name}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        maxLength={maxLength}
        className={`mt-1 ${field}`}
      />
    </label>
  );
}

export function PhoneField({ defaultValue }: { defaultValue: string | null }) {
  return (
    <label className="block">
      <span className="font-semibold">Phone</span>
      <input
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        defaultValue={defaultValue ? formatPhone(defaultValue) : ""}
        placeholder="(312) 555-0100"
        maxLength={25}
        className={`mt-1 ${field}`}
      />
    </label>
  );
}

export function InstagramField({ defaultValue }: { defaultValue: string | null }) {
  return (
    <label className="block">
      <span className="font-semibold">Instagram</span>
      <span className="relative mt-1 block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-muted">@</span>
        <input
          name="instagram"
          defaultValue={defaultValue ?? ""}
          placeholder="yourhandle"
          maxLength={60}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${field} pl-8`}
        />
      </span>
    </label>
  );
}

export function InterestsField({ defaultValue }: { defaultValue: string[] }) {
  return (
    <label className="block">
      <span className="font-semibold">Interests</span> <span className="text-muted">(separate with commas)</span>
      <input
        name="interests"
        defaultValue={defaultValue.join(", ")}
        placeholder="e.g. tennis, Studio Ghibli, coffee"
        className={`mt-1 ${field}`}
      />
    </label>
  );
}

type Simple = { defaultValue: string | null };

// Guests aren't on the roster, so they say who they are.
export function NameField({ defaultValue }: Simple) {
  return (
    <label className="block">
      <span className="font-semibold">Name</span>
      <RequiredMark />
      <input
        name="name"
        required
        maxLength={80}
        autoComplete="name"
        defaultValue={defaultValue ?? ""}
        className={`mt-1 ${field}`}
      />
    </label>
  );
}

export const HometownField = ({ defaultValue }: Simple) => (
  <TextField name="hometown" label="Hometown" defaultValue={defaultValue} maxLength={100} />
);

export const PledgeClassField = ({ defaultValue }: Simple) => (
  <TextField
    name="pledge_class"
    label="Pledge class"
    defaultValue={defaultValue}
    placeholder="e.g. Alpha Gamma (Fall '24)"
    maxLength={60}
  />
);

export const PronounsField = ({ defaultValue }: Simple) => (
  <TextField name="pronouns" label="Pronouns" defaultValue={defaultValue} placeholder="e.g. she/her" maxLength={30} />
);

export const LinkedInField = ({ defaultValue }: Simple) => (
  <TextField
    name="linkedin"
    label="LinkedIn"
    defaultValue={defaultValue}
    placeholder="linkedin.com/in/yourname"
    maxLength={200}
  />
);

export function AboutField({ defaultValue }: Simple) {
  return (
    <label className="block">
      <span className="font-semibold">About me</span>
      <textarea
        name="about"
        rows={5}
        maxLength={1000}
        defaultValue={defaultValue ?? ""}
        className={`mt-1 ${field} h-auto py-2`}
      />
    </label>
  );
}
