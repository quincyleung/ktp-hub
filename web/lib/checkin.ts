import "server-only";
import { APP_URL } from "./chapter";

// Each check-in has one code: 6 letters (the database picks them, consonants
// only, so a code never spells a word). The board shows it as a QR code and
// as letters; it works from when the check-in starts until it ends.

/** What the QR code holds. A phone's camera app opens it too. */
export const checkinUrl = (code: string) => `${APP_URL}/c/${code}`;

export const isOpen = (c: { starts_at: string; ends_at: string }, now = Date.now()) =>
  Date.parse(c.starts_at) <= now && now < Date.parse(c.ends_at);

/** Set up ahead and not open yet. */
export const notOpenYet = (c: { starts_at: string }, now = Date.now()) => now < Date.parse(c.starts_at);
