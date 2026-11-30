import { BADGE, type MemberType } from "@/lib/roles";

export type BadgeRole = MemberType | "lead";

// One look per role everywhere, in the calendar's colors: E-Board navy (like
// chapter events), committee leads a lighter blue (committee meetings; a shade
// deeper than the calendar's so white text is readable), pledges green (rush),
// alumni gray, and brothers, the most common, a soft blue tint. The green and
// gray fills get dark text so they're readable in both themes.
const COLORS: Record<BadgeRole, string> = {
  board: "bg-navy text-white",
  lead: "bg-[#2a75b5] text-white",
  pledge: "bg-ev-rush text-[#123b1f]",
  alumni: "bg-ev-other text-foreground",
  brother: "bg-accent/10 text-accent",
  guest: "bg-ev-other text-foreground",
};

/** A role's tag: `sm` in lists and bylines, `md` on a profile or Home. */
export default function RoleBadge({ role, size = "md" }: { role: BadgeRole; size?: "sm" | "md" }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full font-bold ${
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-3 py-0.5 text-sm"
      } ${COLORS[role]}`}
    >
      {role === "lead" ? "Committee lead" : BADGE[role]}
    </span>
  );
}
