import Link from "next/link";
import { redirect } from "next/navigation";
import { getExtras, NO_EXTRAS, type Extras } from "@/lib/post-extras";
import { getScope } from "@/lib/audience";
import { requirement } from "@/lib/points";
import { getPointUpdates, type HistoryItem } from "@/lib/points-data";
import { getReminders, getUnread, groupLabel, getUpdates, type Reminder, type Update } from "@/lib/posts";
import { fullDateTime, timeAgo, timeUntil } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import Avatar from "../../avatar";
import GroupTag from "../../group-tag";
import { MarkNotificationsSeen } from "../../bell";
import { BellIcon, ChevronRight, ClockIcon, TrophyIcon } from "../../icons";
import LikeButton from "../../like-button";
import { ReadWhenSeen } from "../../mark-read";
import PageHeader from "../../page-header";
import PostExtrasView from "../../post-extras-view";
import { PageSuspense } from "../../spinner";
import RoleBadge from "../../role-badge";
import UnreadDot from "../../unread-dot";
import LoadError from "../../load-error";
import EmptyState from "../../empty-state";

export default function NotificationsPage() {
  return (
    <PageSuspense label="Loading posts">
      <PageHeader title="Notifications" />
      <NotificationsContent />
    </PageSuspense>
  );
}

function UpdateCard({
  update,
  extras,
  now,
  isGuest,
  unread,
}: {
  update: Update;
  extras: Extras;
  now: Date;
  isGuest: boolean;
  unread: boolean; // an announcement they haven't opened (blue dot)
}) {
  const canSeePeople = !isGuest;
  const name = update.author?.name ?? update.created_by;
  const start = update.kind === "event" && update.starts_at ? new Date(update.starts_at) : null;
  const who = (
    <>
      <Avatar name={name} imageUrl={update.author?.imageUrl} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-bold">{name}</span>
          {update.author && <RoleBadge role={update.author.type} size="sm" />}
        </span>
        <span className="block text-sm text-muted">
          {timeAgo(new Date(update.created_at), now)} · {start ? "Event" : "Announcement"}
        </span>
      </span>
      {unread && <UnreadDot />}
    </>
  );

  return (
    <li className="rounded-2xl border border-line bg-surface shadow-card p-4">
      {update.author && canSeePeople ? (
        <Link href={`/people/${update.author.id}`} className="flex items-center gap-3">
          {who}
        </Link>
      ) : (
        <div className="flex items-center gap-3">{who}</div>
      )}
      <Link href={`/posts/${update.id}`} className="mt-3 block">
        <GroupTag label={groupLabel(update)} className="mb-1" />
        <h2 className="text-lg font-bold leading-snug tracking-tight">{update.title}</h2>
        {start && (
          <p className="text-[15px] font-semibold text-accent">
            {fullDateTime(start)}
            {update.location && <> · {update.location}</>}
          </p>
        )}
        {update.body && <p className="mt-1 line-clamp-6 whitespace-pre-line break-words">{update.body}</p>}
      </Link>
      <PostExtrasView postId={update.id} extras={extras} />
      <div className="mt-2">
        <LikeButton postId={update.id} initialLiked={update.liked} initialCount={update.likes} />
      </div>
      {unread && <ReadWhenSeen postId={update.id} />}
    </li>
  );
}

// A reminder sits in the feed like a post, an hour before an event (and goes to
// phones too): "Algos Committee is happening in 45 minutes". It only opens something when the
// event has its own page (an event the board posted in the app).
function ReminderCard({ reminder, now }: { reminder: Reminder; now: Date }) {
  const { event } = reminder;
  const content = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-white">
        <ClockIcon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">Reminder · {timeAgo(new Date(reminder.at), now)}</span>
        <span className="mt-0.5 block text-lg leading-snug tracking-tight">
          <b>{event.title}</b> is happening in {timeUntil(new Date(event.start), now)}
        </span>
      </span>
    </>
  );
  return (
    <li>
      {event.postId ? (
        <Link
          href={`/posts/${event.postId}`}
          className="flex items-start gap-3 rounded-2xl border border-line bg-surface shadow-card p-4 transition active:opacity-80"
        >
          {content}
          <ChevronRight className="mt-2.5 h-5 w-5 shrink-0 text-muted" />
        </Link>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface shadow-card p-4">{content}</div>
      )}
    </li>
  );
}

// Points the board gave you, or dues marked paid: "+5 points for Social".
function PointCard({ item, now }: { item: HistoryItem; now: Date }) {
  const label = requirement(item.category).label;
  const n = Math.abs(item.points);
  const amount = `${item.points > 0 ? "+" : "−"}${n} ${n === 1 ? "point" : "points"}`;
  return (
    <li>
      <Link
        href="/points?tab=yours"
        className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition active:opacity-80"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green/15 text-eyebrow">
          <TrophyIcon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">Points · {timeAgo(new Date(item.at), now)}</span>
          <span className="mt-0.5 block text-lg leading-snug">
            {item.category === "dues" ? (
              <>
                <b>Dues marked paid</b> · {amount}
              </>
            ) : (
              <>
                <b>{amount}</b> {item.points > 0 ? "for" : "from"} {label}
              </>
            )}
          </span>
          {item.note && item.category !== "dues" && (
            <span className="block break-words text-[15px] text-muted">{item.note}</span>
          )}
        </span>
        <ChevronRight className="mt-2.5 h-5 w-5 shrink-0 text-muted" />
      </Link>
    </li>
  );
}

async function NotificationsContent() {
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const [{ now, updates, failed }, { reminders }, points] = await Promise.all([
    getUpdates(viewer.userId, await getScope(viewer)),
    getReminders(viewer.role === "guest"),
    getPointUpdates(viewer.memberId),
  ]);
  const [extras, unread] = await Promise.all([
    getExtras(updates, viewer.userId),
    getUnread(viewer.userId, viewer.email, updates, now),
  ]);

  // One feed, newest first: board posts, event reminders and point updates together.
  const feed = [
    ...updates.map((u) => ({ at: Date.parse(u.created_at), key: u.id, update: u })),
    ...reminders.map((r) => ({ at: r.at, key: r.key, reminder: r })),
    ...points.map((p) => ({ at: Date.parse(p.at), key: `points:${p.id}`, points: p })),
  ].sort((a, b) => b.at - a.at);
  const latest = feed[0]?.at ?? null;

  return (
    <>
      <MarkNotificationsSeen latest={latest} />

      {failed && (
        <LoadError className="mt-6">Posts couldn&apos;t load.</LoadError>
      )}
      {feed.length === 0 && !failed ? (
        <EmptyState icon={BellIcon} className="mt-6">
          Nothing yet.
        </EmptyState>
      ) : (
        <ul className="mt-6 space-y-3">
          {feed.map((item) =>
            "update" in item && item.update ? (
              <UpdateCard
                key={item.key}
                update={item.update}
                extras={extras.get(item.update.id) ?? NO_EXTRAS}
                now={now}
                isGuest={viewer.role === "guest"}
                unread={unread.has(item.update.id)}
              />
            ) : "reminder" in item && item.reminder ? (
              <ReminderCard key={item.key} reminder={item.reminder} now={now} />
            ) : "points" in item && item.points ? (
              <PointCard key={item.key} item={item.points} now={now} />
            ) : null,
          )}
        </ul>
      )}
    </>
  );
}
