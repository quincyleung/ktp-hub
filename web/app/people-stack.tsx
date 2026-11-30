import type { RsvpPerson } from "@/lib/rsvp";
import Avatar from "./avatar";

// A row of up to 5 faces and a "See who's going (12)" toggle that opens the full
// list. Open, the faces row hides, so each face shows once (in the list).
export default function PeopleStack({ title, people, note }: { title: string; people: RsvpPerson[]; note?: string }) {
  return (
    <details className="group/people mt-2">
      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span className="flex -space-x-2 group-open/people:hidden">
          {people.slice(0, 5).map((p) => (
            <span key={p.id} className="rounded-full ring-2 ring-surface">
              <Avatar name={p.name} imageUrl={p.imageUrl} size={28} />
            </span>
          ))}
        </span>
        <span className="text-sm font-semibold text-accent">
          <span className="group-open/people:hidden">{title}</span>
          <span className="hidden group-open/people:inline">Hide</span>
        </span>
      </summary>
      <ul className="mt-2 space-y-1.5">
        {people.map((p) => (
          <li key={p.id} className="flex items-start gap-2 text-[15px]">
            <Avatar name={p.name} imageUrl={p.imageUrl} size={28} />
            <span className="min-w-0 pt-0.5">
              <span className="block truncate">{p.name}</span>
              {/* Why they can't go, when they said. */}
              {p.reason && <span className="block break-words text-sm text-muted">{p.reason}</span>}
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-1.5 text-[13px] text-muted">{note}</p>}
    </details>
  );
}
