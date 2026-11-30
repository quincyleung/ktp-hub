"use client";

import { useEffect, useRef, useState } from "react";
import { chip } from "./ui";

type Tab = { key: string; label: string };

/**
 * A row of pill tabs, navy when picked (People's groups, Home's events, the
 * Points tabs). It scrolls sideways if they don't all fit.
 */
export function TabList({
  label,
  tabs,
  value,
  onChange,
  idPrefix,
}: {
  label: string;
  tabs: Tab[];
  value: string;
  onChange: (key: string) => void;
  idPrefix?: string; // given when each tab has a panel (see Tabs)
}) {
  // The picked tab slides fully into view if it's past either edge (smoothly
  // after a tap, at once when the page opens on it).
  const list = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    const box = list.current;
    const tab = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !tab) return;
    const b = box.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    const by = t.right > b.right - 16 ? t.right - b.right + 16 : t.left < b.left + 16 ? t.left - b.left - 16 : 0;
    if (by) box.scrollBy({ left: by, behavior: first.current ? "instant" : "smooth" });
    first.current = false;
  }, [value]);
  return (
    <div ref={list} role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          id={idPrefix && `${idPrefix}-tab-${t.key}`}
          aria-controls={idPrefix && `${idPrefix}-panel-${t.key}`}
          aria-selected={t.key === value}
          onClick={() => onChange(t.key)}
          className={chip(t.key === value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Tabs with a panel each. Every panel is already on the page, so switching
 * is instant. The open tab goes in the address (?tab=…), so Back returns to it.
 */
export default function Tabs({
  label,
  tabs,
  initial,
}: {
  label: string;
  tabs: (Tab & { content: React.ReactNode })[];
  initial?: string;
}) {
  const [on, setOn] = useState(tabs.some((t) => t.key === initial) ? initial! : tabs[0].key);
  const idPrefix = label.toLowerCase().replace(/\W+/g, "-");
  function change(key: string) {
    setOn(key);
    const url = new URL(window.location.href);
    if (key === tabs[0].key) url.searchParams.delete("tab");
    else url.searchParams.set("tab", key);
    window.history.replaceState(null, "", url);
  }
  return (
    <>
      <div className="mt-4">
        <TabList label={label} tabs={tabs} value={on} onChange={change} idPrefix={idPrefix} />
      </div>
      {tabs.map((t) => (
        <div
          key={t.key}
          role="tabpanel"
          id={`${idPrefix}-panel-${t.key}`}
          aria-labelledby={`${idPrefix}-tab-${t.key}`}
          hidden={t.key !== on}
        >
          {t.content}
        </div>
      ))}
    </>
  );
}
