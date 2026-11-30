import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getScope } from "@/lib/audience";
import { mapsUrl } from "@/lib/chapter";
import { googleCalendarLink } from "@/lib/ics";
import { getExtras, NO_EXTRAS } from "@/lib/post-extras";
import type { Person } from "@/lib/people";
import { getPost, getPostDetails, groupLabel } from "@/lib/posts";
import { BADGE } from "@/lib/roles";
import { clockTime, fullDateTime, longDate } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import Avatar from "../../../avatar";
import BackButton from "../../../back-button";
import DeletePost from "../../../delete-post";
import GroupTag from "../../../group-tag";
import { ClockIcon, PinIcon } from "../../../icons";
import LikeButton from "../../../like-button";
import Linkified from "../../../linkified";
import PostExtrasView from "../../../post-extras-view";
import { pageTitle } from "../../../ui";
import { PageSuspense } from "../../../spinner";

// One event or announcement. Notifications open this page.
export default function PostPage({ params }: PageProps<"/posts/[id]">) {
  return (
    <PageSuspense label="Loading the post">
      <BackButton />
      <PostView params={params} />
    </PageSuspense>
  );
}

// Who posted it, and when. Guests can't open profiles.
function Byline({ author, name, at, linked }: { author: Person | null; name: string; at: Date; linked: boolean }) {
  const who = (
    <>
      <Avatar name={name} imageUrl={author?.imageUrl} size={40} />
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{name}</span>
          {author && (
            <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-bold text-accent">
              {BADGE[author.type]}
            </span>
          )}
        </span>
        <span className="block text-sm text-muted">Posted {fullDateTime(at)}</span>
      </span>
    </>
  );
  return author && linked ? (
    <Link href={`/people/${author.id}`} className="mt-3 flex items-center gap-3 transition active:opacity-70">
      {who}
    </Link>
  ) : (
    <div className="mt-3 flex items-center gap-3">{who}</div>
  );
}

const button =
  "inline-flex h-12 w-full items-center justify-center rounded-xl border border-line bg-background px-4 font-semibold transition active:opacity-80";

async function PostView({ params }: Pick<PageProps<"/posts/[id]">, "params">) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect("/");
  const scope = await getScope(viewer);
  const post = await getPost(id, scope);
  if (!post) notFound();
  const [extrasById, { author, likes, liked }] = await Promise.all([
    getExtras([post], viewer.userId),
    getPostDetails(post, viewer.userId),
  ]);
  const extras = extrasById.get(post.id) ?? NO_EXTRAS;

  const now = new Date();
  const start = post.kind === "event" && post.starts_at ? new Date(post.starts_at) : null;
  const host = (await headers()).get("host");
  const url = `https://${host}/posts/${post.id}`;
  const calendarEvent = start && {
    id: post.id,
    title: post.title,
    start,
    location: post.location,
    details: post.body,
    url,
  };

  return (
    <article>
      <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.1em] text-eyebrow">
        {start ? "Event" : "Announcement"}
        <GroupTag label={groupLabel(post)} className="normal-case tracking-normal" />
      </p>
      <h1 className={`${pageTitle} mt-1`}>{post.title}</h1>

      <Byline
        author={author}
        name={author?.name ?? post.created_by}
        at={new Date(post.created_at)}
        linked={viewer.role !== "guest"}
      />

      {start && (
        <div className="mt-4 space-y-3">
          <div className="flex gap-3">
            <ClockIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <p>
              <span className="block font-semibold">{longDate(start)}</span>
              <span className="text-muted">
                {clockTime(start)}
                {start.getTime() < now.getTime() && " (already started)"}
              </span>
            </p>
          </div>
          {post.location && (
            <div className="flex gap-3">
              <PinIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <p>
                <span className="block font-semibold">{post.location}</span>
                <a
                  href={mapsUrl(post.location)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[15px] font-semibold text-accent underline underline-offset-2"
                >
                  Open in Maps
                </a>
              </p>
            </div>
          )}
        </div>
      )}

      {post.body && (
        <p className="mt-5 whitespace-pre-line break-words">
          <Linkified text={post.body} />
        </p>
      )}
      <PostExtrasView postId={post.id} extras={extras} isGuest={viewer.role === "guest"} />
      <div className="mt-3">
        <LikeButton postId={post.id} initialLiked={liked} initialCount={likes} />
      </div>

      {calendarEvent && (
        <section className="mt-6">
          <h2 className="mb-2 font-semibold">Add to your calendar</h2>
          <div className="grid grid-cols-2 gap-2">
            <a href={googleCalendarLink(calendarEvent)} target="_blank" rel="noopener noreferrer" className={button}>
              Google
            </a>
            <a href={`/posts/${post.id}/event.ics`} className={button}>
              Apple or Outlook
            </a>
          </div>
        </section>
      )}

      {(scope.board || post.author_email === viewer.email) && <DeletePost id={post.id} redirectTo="/" />}
    </article>
  );
}
