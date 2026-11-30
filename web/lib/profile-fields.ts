// Rules for graduation year, majors and minors. Shared by the onboarding and
// profile forms (in the browser) and the save actions (on the server).

export const MAX_LIST = 3; // majors, or minors
export const MAX_NAME = 60; // characters in one major or minor

export function isGradYear(v: string | null | undefined): v is string {
  return !!v && /^\d{4}$/.test(v.trim());
}

// "Computer Science, Economics" -> ["Computer Science", "Economics"]
export function splitList(v: string | null | undefined): string[] {
  return (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Years to pick from: current students' classes, seniors to first-years
// (2027-2030 in fall 2026). The school year turns over in July. A member whose
// saved year is outside that range (an alum, say) keeps it as an option.
export function gradYearOptions(now: Date, current?: string | null): string[] {
  const seniors = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  const years = new Set<string>();
  for (let y = seniors; y <= seniors + 3; y++) years.add(String(y));
  if (isGradYear(current)) years.add(current.trim());
  return [...years].sort();
}

// Members are asked to set up their profile until they have both.
export function profileIsComplete(p: { year: string | null; major: string | null }): boolean {
  return isGradYear(p.year) && splitList(p.major).length > 0;
}

// Phone: US numbers are saved as +13125550100 and shown as (312) 555-0100.
// Numbers starting with + (other countries) are kept as typed digits.
export function normalizePhone(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const digits = t.replace(/\D/g, "");
  if (t.startsWith("+") && !t.startsWith("+1")) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : "";
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return ""; // not a phone number
}

export function formatPhone(phone: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone;
}

// Instagram: "@name", "name" or an instagram.com link, saved as just "name".
export function normalizeInstagram(raw: string): string | null {
  let t = raw.trim();
  if (!t) return null;
  const link = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(t);
  if (link) t = link[1];
  t = t.replace(/^@/, "");
  return /^[a-z0-9._]{1,30}$/i.test(t) ? t : "";
}

