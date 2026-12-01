import { panel } from "./ui";

type Icon = (p: { className?: string }) => React.ReactNode;

/**
 * When a list has nothing in it yet: the section's icon in a soft blue circle
 * and one short line, in a card where the items would be. `action`: a button
 * or link under it (like See all committees).
 */
export default function EmptyState({
  icon: Icon,
  children,
  action,
  className = "mt-3",
}: {
  icon: Icon;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`${panel} flex flex-col items-center px-6 py-7 text-center ${className}`}>
      <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-accent/10 text-accent">
        <Icon className="h-[22px] w-[22px]" />
      </span>
      <p className="mt-3 text-muted">{children}</p>
      {action && <div className="mt-1 w-full max-w-60">{action}</div>}
    </div>
  );
}
