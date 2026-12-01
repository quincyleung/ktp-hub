import Link from "next/link";
import type { CalendarItem } from "@/lib/calendar-feed";
import { eventType } from "@/lib/event-types";
import { getExtras, NO_EXTRAS, type Extras } from "@/lib/post-extras";
import { getScope, postsAsBoard } from "@/lib/audience";
import { getHomeFeed, getUnread, groupLabel, type Post } from "@/lib/posts";
import { withRsvps } from "@/lib/rsvp-data";
import type { Viewer } from "@/lib/viewer";
import { timeAgo } from "@/lib/time";
import EventCard from "./event-card";
import GroupTag from "./group-tag";
import { CalendarIcon, ChevronRight, LinkIcon, MegaphoneIcon, PaperclipIcon, PhotoIcon, PlusIcon, PollIcon } from "./icons";
import Tabs from "./tabs";
import UnreadDot from "./unread-dot";
import { sectionTitle, tappable } from "./ui";
import LoadError from "./load-error";
import EmptyState from "./empty-state";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// "Poll · 2 photos · 1 file", so you know there's more inside.
function Attached({ extras }: { extras: Extras }) {
  const parts = [
    extras.poll && { icon: PollIcon, text: `Poll · ${count(extras.poll.total, "vote")}` },
    extras.photos.length > 0 && { icon: PhotoIcon, text: count(extras.photos.length, "photo") },
    extras.files.length > 0 && { icon: PaperclipIcon, text: count(extras.files.length, "file") },
    extras.links.length > 0 && { icon: LinkIcon, text: count(extras.links.length, "link") },
  ].filter((p) => !!p);
  if (parts.length === 0) return null;
  return (
    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm font-semibold text-accent">
      {parts.map(({ icon: Icon, text }) => (
        <span key={text} className="inline-flex items-center gap-1">
          <Icon className="h-4 w-4" /> {text}
        </span>
      ))}
    </p>
  );
}

const SHOW_ANNOUNCEMENTS = 2; // so Coming up and its For you / All events pills fit on a phone screen
const SHOW_EVENTS = 5; // the next 7 days, but no more than this

/** One announcement on Home and All announcements. `unread`: they haven't opened it (blue dot). */
export function AnnouncementCard({ post, extras, now, unread = false }: { post: Post; extras: Extras; now: Date; unread?: boolean }) {
  const photo = extras.photos[0];
  return (
    <Link
      href={`/posts/${post.id}`}
      className={`flex items-start gap-3 rounded-2xl border border-line bg-surface shadow-card p-4 ${tappable}`}
    >
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
        <MegaphoneIcon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <GroupTag label={groupLabel(post)} className="mb-1" />
        <h3 className="font-semibold leading-snug">{post.title}</h3>
        {post.body && <p className="mt-1 line-clamp-2 whitespace-pre-line break-words">{post.body}</p>}
        <Attached extras={extras} />
        <p className="mt-2 text-sm text-muted">
          {post.created_by.split(" ")[0]} · {timeAgo(new Date(post.created_at), now)}
        </p>
      </div>
      {/* On the right: the photo (with the unread dot on its corner), or the
          unread dot where the chevron goes, or the chevron. */}
      {photo ? (
        <span className="relative shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" loading="lazy" className="h-16 w-16 rounded-xl bg-line object-cover" />
          {unread && <UnreadDot className="absolute -right-1 -top-1 ring-2 ring-surface" />}
        </span>
      ) : unread ? (
        <span className="flex w-5 shrink-0 justify-center pt-[15px]">
          <UnreadDot />
        </span>
      ) : (
        <ChevronRight className="mt-2.5 h-5 w-5 shrink-0 text-muted" />
      )}
    </Link>
  );
}

function AddButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-white transition active:opacity-80"
    >
      <PlusIcon className="h-5 w-5" />
    </Link>
  );
}

function EventList({ items, now, empty }: { items: CalendarItem[]; now: Date; empty: string }) {
  if (items.length === 0) return <EmptyState icon={CalendarIcon}>{empty}</EmptyState>;
  return (
    <ul className="mt-3 space-y-2">
      {items.map((item) => (
        <li key={item.key}>
          <EventCard item={item} now={now} />
        </li>
      ))}
    </ul>
  );
}

// Yours: chapter events, your committees' meetings, and anything you said
// you're going to.
const forYou = (e: CalendarItem) => e.rsvp?.mine === true || !!e.committee?.mine || eventType(e.title) === "chapter";

// Home: announcements first, then the next few events (from the chapter's
// Google Calendar), "For you" or "All events". Board members get a + button
// to post an announcement. `tab`: ?tab=all opens All events.
export default async function HomeFeed({ viewer, tab }: { viewer: Viewer; tab?: string }) {
  const scope = await getScope(viewer);
  // The board posts to anyone; committee leads to the committees they lead;
  // guests like the board, though only they see their posts.
  const canPost = postsAsBoard(scope) || scope.leads.length > 0;
  const feed = await getHomeFeed(scope);
  const { now, announcements, failed } = feed;
  const [extras, upcoming, unread] = await Promise.all([
    getExtras(announcements.slice(0, SHOW_ANNOUNCEMENTS), viewer.userId, { fileLinks: false }),
    withRsvps(feed.upcoming, viewer, now),
    getUnread(viewer.userId, viewer.email, announcements, now),
  ]);
  const extrasOf = (p: Post) => extras.get(p.id) ?? NO_EXTRAS;
  // A few fit on the screen with Coming up; all of them are on All announcements.
  const recent = announcements.slice(0, SHOW_ANNOUNCEMENTS);

  return (
    <>
      {failed && (
        <LoadError className="mt-6">Some posts couldn&apos;t load.</LoadError>
      )}

      {/* Close under "Hi, name"; the bigger gap is between the two sections. */}
      <section className="mt-5" aria-labelledby="announcements-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="announcements-heading" className={sectionTitle}>
            Announcements
          </h2>
          {canPost && <AddButton href="/new" label="Post an announcement" />}
        </div>
        {announcements.length === 0 ? (
          <EmptyState icon={MegaphoneIcon}>No announcements yet.</EmptyState>
        ) : (
          <ul className="mt-3 space-y-2">
            {recent.map((p) => (
              <li key={p.id}>
                <AnnouncementCard post={p} extras={extrasOf(p)} now={now} unread={unread.has(p.id)} />
              </li>
            ))}
          </ul>
        )}
        <Link href="/announcements" className="mt-2 inline-flex py-2 text-[15px] font-semibold text-accent">
          See all announcements
        </Link>
      </section>

      <section className="mt-8" aria-labelledby="upcoming-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="upcoming-heading" className={sectionTitle}>
            Coming up
          </h2>
          <Link href="/calendar" className="text-[15px] font-semibold text-accent">
            Full calendar
          </Link>
        </div>
        <Tabs
          label="Coming up"
          initial={tab}
          tabs={[
            {
              key: "mine",
              label: "For you",
              content: (
                <EventList
                  items={upcoming.filter(forYou).slice(0, SHOW_EVENTS)}
                  now={now}
                  empty="Nothing coming up for you."
                />
              ),
            },
            {
              key: "all",
              label: "All events",
              content: (
                <EventList
                  items={upcoming.slice(0, SHOW_EVENTS)}
                  now={now}
                  empty="Nothing on the calendar in the next 7 days."
                />
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
