"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import {
  cleanUrl,
  FILE_TYPES,
  MAX_BYTES,
  MAX_FILES,
  MAX_LINKS,
  MAX_OPTIONS,
  MAX_PHOTOS,
  MIN_OPTIONS,
  PHOTO_TYPES,
  type LinkItem,
  type Upload,
  type UploadKind,
} from "@/lib/attachments";
import { BUCKET } from "@/lib/post-extras";
import { notifyChapter, UUID } from "@/lib/posts";
import { db } from "@/lib/supabase";
import { getViewer } from "@/lib/viewer";

export type PostResult = { ok: true; message: string } | { ok: false; error: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

const folderFor = (userId: string) => `uploads/${userId.replace(/[^\w-]/g, "")}/`;

// ---------------------------------------------------------------------------
// Uploading photos and files (board, while writing a post)

export type UploadTicket = { path: string; url: string };

/**
 * Board only: a one-time upload link for each photo or file, so the phone
 * sends it straight to Storage (Vercel caps uploads through the app at about
 * 4.5 MB). The post itself is saved later, in createPost.
 */
export async function prepareUploads(
  items: { kind: UploadKind; name: string; size: number; type: string }[],
): Promise<{ ok: true; tickets: UploadTicket[] } | { ok: false; error: string }> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "board") return { ok: false, error: "Only board members can post." };
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_PHOTOS + MAX_FILES) {
    return { ok: false, error: "That's too many files at once." };
  }
  for (const it of items) {
    const types = it?.kind === "photo" ? PHOTO_TYPES : it?.kind === "file" ? FILE_TYPES : [];
    if (!types.includes(it.type)) {
      return { ok: false, error: `${it?.name ?? "That file"} isn't a type the app takes.` };
    }
    if (!(it.size > 0 && it.size <= MAX_BYTES)) return { ok: false, error: `${it.name} is over 10 MB.` };
  }

  const storage = db().storage.from(BUCKET);
  const tickets: UploadTicket[] = [];
  for (const it of items) {
    const safe = String(it.name).replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(-80) || "file";
    const path = `${folderFor(viewer.userId)}${randomUUID()}/${safe}`;
    const { data, error } = await storage.createSignedUploadUrl(path);
    if (error || !data) {
      console.error("prepareUploads failed:", error?.message);
      return { ok: false, error: "Uploads aren't working right now. Try again." };
    }
    tickets.push({ path, url: data.signedUrl });
  }
  return { ok: true, tickets };
}

/** Board only: deletes photos or files they uploaded but took off the post before posting. */
export async function discardUploads(paths: string[]): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "board" || !Array.isArray(paths)) return { ok: false };
  const folder = folderFor(viewer.userId);
  const mine = paths.filter((p) => typeof p === "string" && p.startsWith(folder) && !p.includes("..")).slice(0, 20);
  if (mine.length === 0) return { ok: true };
  // Never one that's already on a post.
  const { data: used } = await db().from("post_attachments").select("path").in("path", mine);
  const posted = new Set((used ?? []).map((u) => u.path as string));
  const loose = mine.filter((p) => !posted.has(p));
  if (loose.length === 0) return { ok: true };
  const { error } = await db().storage.from(BUCKET).remove(loose);
  if (error) console.error("discardUploads failed:", error.message);
  return { ok: !error };
}

type Extras = { uploads: Upload[]; links: LinkItem[]; poll: string[] };

function readExtras(form: FormData): Extras | string {
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("extras") ?? "{}"));
  } catch {
    return "Something in the form didn't look right. Try again.";
  }
  const r = (raw ?? {}) as Partial<Record<keyof Extras, unknown>>;
  const uploads = Array.isArray(r.uploads) ? (r.uploads as Upload[]) : [];
  const links = Array.isArray(r.links) ? (r.links as LinkItem[]) : [];
  const poll = Array.isArray(r.poll) ? (r.poll as unknown[]).map((o) => String(o ?? "").trim()).filter(Boolean) : [];

  if (uploads.filter((u) => u?.kind === "photo").length > MAX_PHOTOS) return `Up to ${MAX_PHOTOS} photos.`;
  if (uploads.filter((u) => u?.kind === "file").length > MAX_FILES) return `Up to ${MAX_FILES} files.`;
  if (links.length > MAX_LINKS) return `Up to ${MAX_LINKS} links.`;

  const cleanLinks: LinkItem[] = [];
  for (const l of links) {
    const raw = String(l?.url ?? "").trim();
    const label = String(l?.label ?? "").trim();
    if (!raw && !label) continue; // an empty link box
    if (!raw) return `Add the link for "${label}".`;
    const url = cleanUrl(raw);
    if (!url) return `"${raw}" doesn't look like a link.`;
    if (label.length > 60) return "Keep link names under 60 characters.";
    cleanLinks.push({ label, url });
  }

  if (r.poll !== undefined && Array.isArray(r.poll) && r.poll.length > 0) {
    if (poll.length < MIN_OPTIONS) return "A poll needs at least 2 choices.";
    if (poll.length > MAX_OPTIONS) return `Up to ${MAX_OPTIONS} choices.`;
    if (poll.some((o) => o.length > 80)) return "Keep each choice under 80 characters.";
    if (new Set(poll.map((o) => o.toLowerCase())).size !== poll.length) return "Two choices are the same.";
  }
  return { uploads, links: cleanLinks, poll };
}

// ---------------------------------------------------------------------------
// Posting

// Board only: posts an announcement to the chapter and, unless "Notify
// everyone" is unchecked, sends a notification to every member's phone.
// Events aren't posted here: the board adds them to the chapter's Google
// Calendar, and the app shows them from there.
export async function createPost(form: FormData): Promise<PostResult> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "board") return { ok: false, error: "Only board members can post." };

  const title = text(form, "title");
  const body = text(form, "body");
  const notify = form.get("notify") === "on";

  if (!title) return { ok: false, error: "Add a title." };
  if (title.length > 120) return { ok: false, error: "Keep the title under 120 characters." };
  if (body.length > 2000) return { ok: false, error: "Keep the details under 2,000 characters." };
  const extras = readExtras(form);
  if (typeof extras === "string") return { ok: false, error: extras };

  // Only this board member's own uploads, and only ones that really arrived.
  // The size and type come from Storage, not from the form.
  const folder = folderFor(viewer.userId);
  const storage = db().storage.from(BUCKET);
  const attachments: { kind: UploadKind; path: string; name: string; size: number; mime: string; position: number }[] = [];
  for (const [i, u] of extras.uploads.entries()) {
    if (typeof u?.path !== "string" || !u.path.startsWith(folder) || u.path.includes("..")) {
      return { ok: false, error: "One of the uploads didn't look right. Remove it and add it again." };
    }
    const dir = u.path.slice(0, u.path.lastIndexOf("/"));
    const file = u.path.slice(u.path.lastIndexOf("/") + 1);
    const { data } = await storage.list(dir, { search: file, limit: 1 });
    const meta = data?.find((d) => d.name === file)?.metadata as { size?: number; mimetype?: string } | undefined;
    if (!meta?.size) return { ok: false, error: `${u.name || "A file"} didn't finish uploading. Add it again.` };
    attachments.push({
      kind: u.kind === "photo" ? "photo" : "file",
      path: u.path,
      name: String(u.name || file).slice(0, 200),
      size: meta.size,
      mime: meta.mimetype ?? "application/octet-stream",
      position: i,
    });
  }

  const { data, error } = await db()
    .from("posts")
    .insert({
      audience: "chapter",
      kind: "announcement",
      title,
      body: body || null,
      notify,
      created_by: viewer.name,
      author_email: viewer.email,
      links: extras.links,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createPost failed:", error?.message);
    return { ok: false, error: "The post couldn't be saved. Try again." };
  }

  // Attachments and the poll. If either fails, take the post back down.
  const [att, poll] = await Promise.all([
    attachments.length
      ? db().from("post_attachments").insert(attachments.map((a) => ({ ...a, post_id: data.id })))
      : Promise.resolve({ error: null }),
    extras.poll.length
      ? db()
          .from("poll_options")
          .insert(extras.poll.map((label, position) => ({ post_id: data.id, label, position })))
      : Promise.resolve({ error: null }),
  ]);
  if (att.error || poll.error) {
    console.error("createPost extras failed:", att.error?.message, poll.error?.message);
    await db().from("posts").delete().eq("id", data.id);
    return { ok: false, error: "The post couldn't be saved. Try again." };
  }

  let message = "Posted without a notification.";
  if (notify) {
    const url = `/posts/${data.id}`;
    const fallback = extras.poll.length
      ? "Vote in the board's poll"
      : attachments.some((a) => a.kind === "photo")
        ? "New photos from the board"
        : "New announcement from the board";
    const payload = { title, body: body ? (body.length > 140 ? `${body.slice(0, 139)}…` : body) : fallback, url };
    try {
      const { people, failed } = await notifyChapter(payload);
      message =
        people === 0
          ? "Posted. Nobody has notifications on yet, so no one was notified."
          : `Posted and sent to ${people} ${people === 1 ? "person" : "people"}.`;
      if (failed > 0) message += ` ${failed} ${failed === 1 ? "phone" : "phones"} didn't get it.`;
    } catch (err) {
      console.error("notifyChapter failed:", err);
      message = "Posted, but the notifications couldn't be sent.";
    }
  }

  refresh();
  return { ok: true, message };
}

// Board only: removes a chapter post from the homepage, with its photos and files.
export async function deletePost(id: string): Promise<PostResult> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "board") return { ok: false, error: "Only board members can delete posts." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That post doesn't exist." };

  const { data: files } = await db().from("post_attachments").select("path").eq("post_id", id);
  const { error } = await db().from("posts").delete().eq("id", id).eq("audience", "chapter");
  if (error) {
    console.error("deletePost failed:", error.message);
    return { ok: false, error: "The post couldn't be deleted. Try again." };
  }
  const paths = (files ?? []).map((f) => f.path as string);
  if (paths.length) {
    const { error: removeError } = await db().storage.from(BUCKET).remove(paths);
    if (removeError) console.error("Removing a post's files failed:", removeError.message);
  }
  refresh();
  return { ok: true, message: "Deleted." };
}

// Likes on the notifications feed. Anyone signed in can like a post.
export async function setLike(postId: string, like: boolean): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || typeof postId !== "string" || !UUID.test(postId)) return { ok: false };
  const likes = db().from("post_likes");
  const { error } = like
    ? await likes.upsert({ post_id: postId, user_id: viewer.userId }, { ignoreDuplicates: true })
    : await likes.delete().eq("post_id", postId).eq("user_id", viewer.userId);
  if (error) console.error("setLike failed:", error.message);
  return { ok: !error };
}

/**
 * Votes in a poll, changes a vote, or (optionId null) takes it back. Anyone
 * signed in can vote; guests' votes only count in what they see themselves.
 */
export async function votePoll(postId: string, optionId: string | null): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || typeof postId !== "string" || !UUID.test(postId)) return { ok: false };
  const votes = db().from("poll_votes");
  if (optionId === null) {
    const { error } = await votes.delete().eq("post_id", postId).eq("user_id", viewer.userId);
    if (error) console.error("votePoll failed:", error.message);
    refresh();
    return { ok: !error };
  }
  if (typeof optionId !== "string" || !UUID.test(optionId)) return { ok: false };
  const { data: option } = await db()
    .from("poll_options")
    .select("id")
    .eq("id", optionId)
    .eq("post_id", postId)
    .maybeSingle();
  if (!option) return { ok: false };
  const { error } = await votes.upsert(
    { post_id: postId, option_id: optionId, user_id: viewer.userId, is_member: viewer.role !== "guest" },
    { onConflict: "post_id,user_id" },
  );
  if (error) console.error("votePoll failed:", error.message);
  refresh();
  return { ok: !error };
}
