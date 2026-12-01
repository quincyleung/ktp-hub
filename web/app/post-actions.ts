"use server";

import { randomUUID } from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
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
import { audienceEmails, audienceOptions, canSee, getScope, type Audience } from "@/lib/audience";
import { BUCKET } from "@/lib/post-extras";
import { notifyChapter, UUID } from "@/lib/posts";
import { db } from "@/lib/supabase";
import { getViewer, type Viewer } from "@/lib/viewer";

export type PostResult = { ok: true; message: string } | { ok: false; error: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// Upload space: a guest's photos and files in all, and anyone's not posted yet.
const GUEST_TOTAL_BYTES = 25 * 1024 * 1024;
const UNPOSTED_BYTES = 100 * 1024 * 1024;

const folderFor = (userId: string) => `uploads/${userId.replace(/[^\w-]/g, "")}/`;

/** The board, and committee leads who lead a committee, can post. Guests too, to themselves. */
async function poster(): Promise<Viewer | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  if (viewer.role === "guest") return viewer;
  const scope = await getScope(viewer);
  return scope.board || scope.leads.length > 0 ? viewer : null;
}

/** Can the person looking see this post? For likes and votes. */
async function seesPost(viewer: Viewer, postId: string): Promise<boolean> {
  const { data } = await db()
    .from("posts")
    .select("audience, committee_id, author_email, demo_owner")
    .eq("id", postId)
    .maybeSingle();
  return !!data && canSee(data, await getScope(viewer));
}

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
  const viewer = await poster();
  if (!viewer) return { ok: false, error: "Only the board and committee leads can post." };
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

  // How much this person has stored already, so nobody can fill the storage:
  // guests get GUEST_TOTAL_BYTES in all; everyone gets UNPOSTED_BYTES of files
  // not on a post yet (those are cleared a day after uploading).
  const asking = items.reduce((sum, it) => sum + it.size, 0);
  const { data: used, error: usedError } = await db()
    .rpc("upload_usage", { p_folder: folderFor(viewer.userId) })
    .single<{ total: number; unposted: number }>();
  if (usedError) {
    // If it can't be checked, don't stop the board from posting.
    console.error("Checking upload space failed:", usedError.message);
  } else if (viewer.role === "guest" && Number(used.total) + asking > GUEST_TOTAL_BYTES) {
    return { ok: false, error: "That's over the 25 MB of photos and files you can have. Delete a post with some to make room." };
  } else if (Number(used.unposted) + asking > UNPOSTED_BYTES) {
    return { ok: false, error: "Too many uploads are waiting to be posted. Try again tomorrow." };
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
  const viewer = await poster();
  if (!viewer || !Array.isArray(paths)) return { ok: false };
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
// A guest's post (and its notification) reaches only themselves.
// Events aren't posted here: the board adds them to the chapter's Google
// Calendar, and the app shows them from there.
export async function createPost(form: FormData): Promise<PostResult> {
  const viewer = await poster();
  if (!viewer) return { ok: false, error: "Only the board and committee leads can post." };

  const title = text(form, "title");
  const body = text(form, "body");
  const notify = form.get("notify") === "on";

  // Who it's for: only a choice the form offered this person (leads: their committees).
  const sendTo = text(form, "audience") || "chapter";
  const options = await audienceOptions(viewer);
  const picked = options.find((o) => o.value === sendTo);
  if (!picked) return { ok: false, error: "Pick who it's for." };
  const [audience, committeeId] = sendTo.startsWith("committee:")
    ? (["committee", sendTo.slice("committee:".length)] as const)
    : ([sendTo as Audience, null] as const);

  if (!title) return { ok: false, error: "Add a title." };
  if (title.length > 120) return { ok: false, error: "Keep the title under 120 characters." };
  if (body.length > 2000) return { ok: false, error: "Keep the details under 2,000 characters." };
  const extras = readExtras(form);
  if (typeof extras === "string") return { ok: false, error: extras };
  const guest = viewer.role === "guest";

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
      audience: guest ? "demo" : audience,
      demo_owner: guest ? viewer.userId : null,
      committee_id: guest ? null : committeeId,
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
    const from = audience === "committee" ? `for ${picked.label}` : "from the board";
    const fallback = extras.poll.length
      ? "Vote in the new poll"
      : attachments.some((a) => a.kind === "photo")
        ? `New photos ${from}`
        : `New announcement ${from}`;
    const payload = { title, body: body ? (body.length > 140 ? `${body.slice(0, 139)}…` : body) : fallback, url };
    try {
      // A group's announcement only goes to that group's phones; a guest's, only to their own.
      const only = guest || audience === "chapter" ? undefined : await audienceEmails(audience, committeeId);
      const { people, failed } = await notifyChapter(
        payload,
        "announcement",
        new Set(),
        only,
        guest ? viewer.userId : undefined,
      );
      const to = audience === "chapter" ? "" : ` to ${picked.label}`;
      message =
        people === 0
          ? `Posted${to}. Nobody there has notifications on yet, so no one was notified.`
          : `Posted${to} and sent to ${people} ${people === 1 ? "person" : "people"}.`;
      if (failed > 0) message += ` ${failed} ${failed === 1 ? "phone" : "phones"} didn't get it.`;
    } catch (err) {
      console.error("notifyChapter failed:", err);
      message = "Posted, but the notifications couldn't be sent.";
    }
  }

  refresh();
  return { ok: true, message };
}

// Whoever posted it (only them): removes a post, with its photos and files.
export async function deletePost(id: string): Promise<PostResult> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in first." };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, error: "That post doesn't exist." };
  const { data: post } = await db().from("posts").select("author_email, audience, demo_owner").eq("id", id).maybeSingle();
  // Guests only ever see (and can delete) their own made-up posts.
  const demo = post?.audience === "demo";
  if (!post || (demo ? post.demo_owner !== viewer.userId : viewer.role === "guest")) {
    return { ok: false, error: "That post doesn't exist." };
  }
  // Only whoever posted it can delete it (not the rest of the board).
  const mine = demo || (!!viewer.email && (post.author_email as string | null)?.toLowerCase() === viewer.email);
  if (!mine) return { ok: false, error: "Only whoever posted it can delete it." };

  const { data: files } = await db().from("post_attachments").select("path").eq("post_id", id);
  const { error } = await db().from("posts").delete().eq("id", id);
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
  // Also drop the phone's saved copy of Home (where Delete goes next), so the post is gone there too.
  revalidatePath("/");
  return { ok: true, message: "Deleted." };
}

/**
 * Marks posts read (no more blue dot on Home and in the lists): opening one,
 * or scrolling past it in Notifications.
 */
export async function markRead(postIds: string[]): Promise<void> {
  const viewer = await getViewer();
  if (!viewer || !Array.isArray(postIds) || postIds.length === 0 || postIds.length > 50) return;
  if (!postIds.every((id) => typeof id === "string" && UUID.test(id))) return;
  const [{ data }, scope] = await Promise.all([
    db().from("posts").select("id, audience, committee_id, author_email, demo_owner").in("id", postIds),
    getScope(viewer),
  ]);
  const seen = (data ?? []).filter((p) => canSee(p, scope)).map((p) => p.id as string);
  if (seen.length === 0) return;
  const { error } = await db()
    .from("post_reads")
    .upsert(
      seen.map((id) => ({ user_id: viewer.userId, post_id: id })),
      { onConflict: "user_id,post_id", ignoreDuplicates: true },
    );
  if (error) console.error("markRead failed:", error.message);
  // Home and the lists the phone kept show it as read on the way back.
  else revalidatePath("/");
}

// Likes on the notifications feed. Anyone signed in can like a post.
export async function setLike(postId: string, like: boolean): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer || typeof postId !== "string" || !UUID.test(postId)) return { ok: false };
  if (!(await seesPost(viewer, postId))) return { ok: false };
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
  if (!(await seesPost(viewer, postId))) return { ok: false };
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
