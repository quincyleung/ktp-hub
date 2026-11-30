"use client";

import { useState } from "react";
import { TabList } from "./tabs";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "liked", label: "Liked" },
];

const EMPTY: Record<string, string> = {
  all: "No announcements yet.",
  unread: "No unread announcements.",
  liked: "No liked announcements.",
};

export type AnnouncementItem = { id: string; unread: boolean; liked: boolean; card: React.ReactNode };

// All announcements: All, Unread (not opened yet), or Liked. The cards come
// from the server already drawn; this only picks which show.
export default function AnnouncementsView({ items }: { items: AnnouncementItem[] }) {
  const [filter, setFilter] = useState("all");
  const shown = items.filter((i) => filter === "all" || (filter === "unread" ? i.unread : i.liked));
  return (
    <>
      <div className="mt-4">
        <TabList label="Show" tabs={FILTERS} value={filter} onChange={setFilter} idPrefix="announcements" />
      </div>
      <div role="tabpanel" id={`announcements-panel-${filter}`} aria-labelledby={`announcements-tab-${filter}`}>
        {shown.length === 0 ? (
          <p className="mt-4 text-muted">{EMPTY[filter]}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {shown.map((i) => (
              <li key={i.id}>{i.card}</li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
