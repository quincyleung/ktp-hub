// Shared looks, so pages match the chapter website: white cards with a light
// border on an off-white page, KTP blue, Fraunces titles and green labels.

/** A white box with a border and a soft shadow: lists, groups of settings. */
export const panel = "rounded-2xl border border-line bg-surface shadow-card";

export const card = `${panel} p-5`;

export const primaryButton =
  "mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 font-semibold text-white transition active:opacity-80 disabled:opacity-60";

// White with an outline.
export const secondaryButton =
  "mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-5 font-semibold transition active:opacity-80 disabled:opacity-60";

// A text box or dropdown. Add a top margin where it sits under a label. The one
// you're typing in gets a thicker blue outline (1.5px: border plus a half-pixel ring).
export const field =
  "block h-12 w-full rounded-xl border border-control bg-surface px-3.5 text-[17px] outline-none transition-colors placeholder:text-muted focus:border-accent focus:ring-[0.5px] focus:ring-accent";

export const pageTitle = "font-display text-[30px] font-semibold leading-tight text-heading";
export const sectionTitle = "font-display text-[21px] font-semibold leading-snug text-heading";

// The site's small green capitals above a title, like "UCHICAGO · PROFESSIONAL TECHNOLOGY FRATERNITY".
export const eyebrow = "text-[13px] font-semibold uppercase tracking-[0.1em] text-eyebrow";

// A card you can tap: it gives a little as your finger presses it.
export const tappable = "transition active:scale-[0.98] active:opacity-90";

// Filter chips, like the term pills in KTP's app: solid blue when chosen, white otherwise.
export const chip = (on: boolean) =>
  `inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-[15px] font-semibold transition-colors ${
    on ? "border-navy bg-navy text-white" : "border-line bg-surface text-foreground"
  }`;
