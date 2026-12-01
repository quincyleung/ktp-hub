"use client";

import { useState } from "react";
import { TabList } from "./tabs";
import EmptyState from "./empty-state";
import { CheckIcon, HeartIcon, MegaphoneIcon } from "./icons";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "liked", label: "Liked" },
];

const EMPTY: Record<string, { text: string; icon: (p: { className?: string }) => React.ReactNode }> = {
  all: { text: "No announcements yet.", icon: MegaphoneIcon },
  unread: { text: "No unread announcements.", icon: CheckIcon },
  liked: { text: "No liked announcements.", icon: HeartIcon },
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
          <EmptyState icon={EMPTY[filter].icon} className="mt-4">
            {EMPTY[filter].text}
          </EmptyState>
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
