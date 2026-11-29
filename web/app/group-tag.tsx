// "Board only", "Committee leads", "Algos committee": who an announcement went to.
// Nothing for announcements to everyone.
export default function GroupTag({ label, className = "" }: { label: string | null; className?: string }) {
  if (!label) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full bg-navy/10 px-2 py-0.5 text-[11px] font-bold text-navy dark:bg-white/10 dark:text-white ${className}`}
    >
      {label}
    </span>
  );
}
