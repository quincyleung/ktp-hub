// Reading a check-in code: the link inside the QR code, or the 6 letters
// typed in. Shared by the scanner (to skip QR codes that aren't ours) and the server.

/** Guests' check-ins all show this code. Real codes have no vowels, so they never match it. */
export const SAMPLE_CODE = "KTPHUB";

const LINK = /\/c\/([a-z]{6})(?:[/?#]|$)/i;

export function parseScan(text: string): string | null {
  const t = text.trim();
  const link = LINK.exec(t);
  if (link) return link[1].toUpperCase();
  const letters = t.replace(/[\s-]+/g, "");
  return /^[a-z]{6}$/i.test(letters) ? letters.toUpperCase() : null;
}

/** "KQX MRT", easier to read off a screen. */
export const spacedCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
