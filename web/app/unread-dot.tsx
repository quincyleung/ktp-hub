/** The blue dot on an announcement you haven't opened. */
export default function UnreadDot({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#2a75b5] ${className}`}>
      <span className="sr-only">Unread</span>
    </span>
  );
}
