"use client";

import { useState } from "react";
import { chip } from "./ui";

type Tab = { key: string; label: string };

/**
 * Tabs in the app's pill style (navy when picked). `pills`: separate pills
 * that scroll sideways if they don't fit (People's groups). `bar`: one bar
 * split evenly, so every tab is always in view (Points' sections).
 */
export function TabList({
  label,
  tabs,
  value,
  onChange,
  idPrefix,
  look = "pills",
}: {
  label: string;
  tabs: Tab[];
  value: string;
  onChange: (key: string) => void;
  idPrefix?: string; // given when each tab has a panel (see Tabs)
  look?: "pills" | "bar";
}) {
  if (look === "bar") {
    return (
      <div role="tablist" aria-label={label} className="flex rounded-full border border-line bg-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={idPrefix && `${idPrefix}-tab-${t.key}`}
            aria-controls={idPrefix && `${idPrefix}-panel-${t.key}`}
            aria-selected={t.key === value}
            onClick={() => onChange(t.key)}
            className={`h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-1 text-[14px] font-semibold transition-colors ${
              t.key === value ? "bg-navy text-white" : "text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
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
        <TabList label={label} tabs={tabs} value={on} onChange={change} idPrefix={idPrefix} look="bar" />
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
