import "server-only";
import type { LinkItem } from "./attachments";
import { cleanUrl } from "./attachments";
import { db } from "./supabase";

// Photos, files, links and polls on announcements, loaded for a page of posts.
// Photos and files live in a private Storage bucket; each page load gets links
// to them that work for an hour.

export const BUCKET = "post-files";
const LINK_HOURS = 60 * 60;

export type Photo = { id: string; url: string; name: string };
export type FileItem = { id: string; url: string; name: string; size: number; mime: string };
export type PollOption = { id: string; label: string; votes: number };
export type Poll = { options: PollOption[]; total: number; myVote: string | null };
export type Extras = { photos: Photo[]; files: FileItem[]; links: LinkItem[]; poll: Poll | null };

export const NO_EXTRAS: Extras = { photos: [], files: [], links: [], poll: null };

/** Links saved on a post, keeping only well-formed ones. */
export function readLinks(raw: unknown): LinkItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l) => {
    const url = typeof l?.url === "string" ? cleanUrl(l.url) : null;
    return url ? [{ label: typeof l?.label === "string" ? l.label : "", url }] : [];
  });
}

type Attachment = { id: string; post_id: string; kind: string; path: string; name: string; size: number; mime: string };

/**
 * Everything attached to these posts, by post id. Poll counts are the
 * chapter's votes; a guest's own vote counts too, but only for them.
 * `fileLinks: false` skips the download links for files (Home only shows how many).
 */
export async function getExtras(
  posts: { id: string; links?: unknown }[],
  userId: string,
  { fileLinks = true } = {},
): Promise<Map<string, Extras>> {
  const result = new Map<string, Extras>(
    posts.map((p) => [p.id, { photos: [], files: [], links: readLinks(p.links), poll: null }]),
  );
  const ids = posts.map((p) => p.id);
  if (ids.length === 0) return result;

  const [attachments, options, votes] = await Promise.all([
    db().from("post_attachments").select("id, post_id, kind, path, name, size, mime").in("post_id", ids).order("position"),
    db().from("poll_options").select("id, post_id, label").in("post_id", ids).order("position"),
    db().from("poll_votes").select("post_id, option_id, user_id, is_member").in("post_id", ids),
  ]);
  for (const r of [attachments, options, votes]) if (r.error) console.error("Loading post extras failed:", r.error.message);

  // Links to the files: photos in one batch; files one by one, so each downloads under its own name.
  const rows = (attachments.data ?? []) as Attachment[];
  const photos = rows.filter((a) => a.kind === "photo");
  const files = rows.filter((a) => a.kind === "file");
  const storage = db().storage.from(BUCKET);
  const [photoLinks, links] = await Promise.all([
    photos.length ? storage.createSignedUrls(photos.map((p) => p.path), LINK_HOURS) : Promise.resolve({ data: [] }),
    fileLinks
      ? Promise.all(files.map((f) => storage.createSignedUrl(f.path, LINK_HOURS, { download: f.name })))
      : Promise.resolve([]),
  ]);
  const photoUrl = new Map((photoLinks.data ?? []).map((l) => [l.path, l.signedUrl]));
  for (const p of photos) {
    const url = photoUrl.get(p.path);
    if (url) result.get(p.post_id)?.photos.push({ id: p.id, url, name: p.name });
  }
  files.forEach((f, i) => {
    const url = fileLinks ? links[i]?.data?.signedUrl : "";
    if (url !== undefined) result.get(f.post_id)?.files.push({ id: f.id, url, name: f.name, size: f.size, mime: f.mime });
  });

  const counted = (votes.data ?? []).filter((v) => v.is_member || v.user_id === userId);
  for (const o of options.data ?? []) {
    const extras = result.get(o.post_id as string);
    if (!extras) continue;
    extras.poll ??= { options: [], total: 0, myVote: null };
    const n = counted.filter((v) => v.option_id === o.id).length;
    extras.poll.options.push({ id: o.id as string, label: o.label as string, votes: n });
    extras.poll.total += n;
  }
  for (const v of votes.data ?? []) {
    const poll = result.get(v.post_id as string)?.poll;
    if (poll && v.user_id === userId) poll.myVote = v.option_id as string;
  }
  return result;
}
