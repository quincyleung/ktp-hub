import { fileKind, fileSize, linkLabel } from "@/lib/attachments";
import type { Extras } from "@/lib/post-extras";
import { ExternalIcon, FileIcon } from "./icons";
import PhotoGrid from "./photo-grid";
import PollCard from "./poll-card";

// What's attached to an announcement, under its text: photos, the poll,
// links, then files. Used on the post's page and in Notifications.
export default function PostExtrasView({
  postId,
  extras,
  isGuest,
}: {
  postId: string;
  extras: Extras;
  isGuest: boolean;
}) {
  const { photos, poll, links, files } = extras;
  return (
    <>
      <PhotoGrid photos={photos} />
      {poll && <PollCard postId={postId} poll={poll} isGuest={isGuest} />}
      {(links.length > 0 || files.length > 0) && (
        <ul className="mt-3 space-y-2">
          {links.map((l) => (
            <li key={l.url}>
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-background px-3.5 py-2 transition active:opacity-80"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-accent">{linkLabel(l)}</span>
                  {l.label && <span className="block truncate text-sm text-muted">{new URL(l.url).hostname}</span>}
                </span>
                <ExternalIcon className="h-5 w-5 shrink-0 text-muted" />
              </a>
            </li>
          ))}
          {files.map((f) => (
            <li key={f.id}>
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-background px-3.5 py-2 transition active:opacity-80"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                  <FileIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{f.name}</span>
                  <span className="block text-sm text-muted">
                    {fileKind(f.mime, f.name)} · {fileSize(f.size)}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
