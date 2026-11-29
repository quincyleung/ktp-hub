"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  FILE_ACCEPT,
  FILE_TYPES,
  fileSize,
  fileType,
  MAX_BYTES,
  MAX_FILES,
  MAX_LINKS,
  MAX_OPTIONS,
  MAX_PHOTOS,
  PHOTO_MAX_SIDE,
  PHOTO_TYPES,
  type LinkItem,
  type UploadKind,
} from "@/lib/attachments";
import { FileIcon, LinkIcon, PaperclipIcon, PhotoIcon, PlusIcon, PollIcon, XIcon } from "./icons";
import { createPost, discardUploads, prepareUploads, type PostResult } from "./post-actions";
import { Spinner } from "./spinner";
import { card, field, primaryButton, secondaryButton } from "./ui";

type Upload = {
  key: string;
  kind: UploadKind;
  name: string;
  size: number;
  preview: string | null; // a photo's thumbnail, from the phone
  status: "uploading" | "done" | "failed";
  path: string | null;
};

// Phone photos are often 3 to 5 MB. Redraw them as a JPEG no bigger than
// 1600 pixels on the long side, which still looks sharp full screen.
// GIFs stay as they are, so they keep moving.
async function shrinkPhoto(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

// A text box inside a gray box: white, with an outline, so it doesn't blend in.
const boxField = field.replace("border-transparent bg-surface", "border-line bg-background");

const smallButton =
  "inline-flex h-10 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[15px] font-semibold transition active:opacity-80 disabled:opacity-50";
const removeButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition active:opacity-60";

// The board's form for a new announcement (the + button on Home), with
// photos, files, links and a poll if they want. Events go on the chapter's
// Google Calendar instead.
// `audiences`: who this person can send to. The board: everyone, the board,
// committee leads, or a committee. A committee lead: their committees only.
export default function PostForm({ audiences }: { audiences: { value: string; label: string }[] }) {
  const router = useRouter();
  const [sendTo, setSendTo] = useState(audiences[0]?.value ?? "chapter");
  const toLabel = audiences.find((a) => a.value === sendTo)?.label ?? "Everyone";
  const toEveryone = sendTo === "chapter";
  const [result, setResult] = useState<PostResult | null>(null);
  const [pending, startTransition] = useTransition();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [links, setLinks] = useState<LinkItem[]>([]);
  const [poll, setPoll] = useState<string[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const photos = uploads.filter((u) => u.kind === "photo");
  const files = uploads.filter((u) => u.kind === "file");
  const uploading = uploads.some((u) => u.status === "uploading");

  const update = (key: string, change: Partial<Upload>) =>
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));

  async function add(kind: UploadKind, picked: File[]) {
    setNote(null);
    const max = kind === "photo" ? MAX_PHOTOS : MAX_FILES;
    const room = max - (kind === "photo" ? photos.length : files.length);
    if (picked.length > room) {
      setNote(`Up to ${max} ${kind}s on a post.${room > 0 ? ` Added the first ${room}.` : ""}`);
      picked = picked.slice(0, Math.max(0, room));
    }
    if (picked.length === 0) return;

    const ready: { file: File; type: string }[] = [];
    for (const original of picked) {
      const file = kind === "photo" ? await shrinkPhoto(original) : original;
      const type = fileType(file);
      if (kind === "photo" && !PHOTO_TYPES.includes(type)) {
        setNote(`${original.name} couldn't be read as a photo. Try a JPG or PNG.`);
      } else if (kind === "file" && !FILE_TYPES.includes(type)) {
        setNote(`${original.name} isn't a type the app takes: PDF, Word, PowerPoint, Excel, or text.`);
      } else if (file.size > MAX_BYTES) {
        setNote(`${original.name} is ${fileSize(file.size)}. Files can be up to 10 MB.`);
      } else {
        ready.push({ file, type });
      }
    }
    if (ready.length === 0) return;

    const added: Upload[] = ready.map(({ file }) => ({
      key: crypto.randomUUID(),
      kind,
      name: file.name,
      size: file.size,
      preview: kind === "photo" ? URL.createObjectURL(file) : null,
      status: "uploading",
      path: null,
    }));
    setUploads((list) => [...list, ...added]);

    const tickets = await prepareUploads(
      ready.map(({ file, type }) => ({ kind, name: file.name, size: file.size, type })),
    ).catch(() => null);
    if (!tickets?.ok) {
      setNote(tickets?.error ?? "Uploads aren't working right now. Try again.");
      added.forEach((u) => update(u.key, { status: "failed" }));
      return;
    }
    // Straight from the phone to Storage, all at once.
    await Promise.all(
      ready.map(async ({ file, type }, i) => {
        const { url, path } = tickets.tickets[i];
        try {
          const res = await fetch(url, { method: "PUT", headers: { "content-type": type }, body: file });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          update(added[i].key, { status: "done", path });
        } catch (err) {
          console.error("Upload failed:", err);
          update(added[i].key, { status: "failed" });
        }
      }),
    );
  }

  function remove(u: Upload) {
    if (u.preview) URL.revokeObjectURL(u.preview);
    if (u.path) void discardUploads([u.path]);
    setUploads((list) => list.filter((x) => x.key !== u.key));
  }

  function clear() {
    uploads.forEach((u) => u.preview && URL.revokeObjectURL(u.preview));
    setUploads([]);
    setLinks([]);
    setPoll(null);
    setNote(null);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploads.some((u) => u.status === "failed")) {
      setResult({ ok: false, error: "Something didn't upload. Remove it (the ✕), then add it again." });
      return;
    }
    const data = new FormData(e.currentTarget);
    data.set(
      "extras",
      JSON.stringify({
        uploads: uploads.map((u) => ({ kind: u.kind, path: u.path, name: u.name })),
        links,
        poll: poll ?? [],
      }),
    );
    setResult(null);
    startTransition(async () => {
      const r = await createPost(data);
      if (r.ok) clear();
      setResult(r);
    });
  }

  function cancel() {
    const paths = uploads.flatMap((u) => (u.path ? [u.path] : []));
    if (paths.length) void discardUploads(paths);
    clear();
    if (window.history.length > 1) router.back();
    else router.push("/");
  }

  if (result?.ok) {
    return (
      <section className={`${card} mt-4`}>
        <p role="status" className="font-semibold">
          {result.message} ✓
        </p>
        <Link href="/" className={primaryButton}>
          Back to Home
        </Link>
        <button type="button" className={secondaryButton} onClick={() => setResult(null)}>
          Post another
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <p className="text-[15px] text-muted">
        Adding an event? Put it on the chapter&apos;s Google Calendar. It shows up in the app on its own.
      </p>

      {audiences.length > 1 ? (
        <label className="block">
          <span className="font-semibold">Send to</span>
          <select name="audience" value={sendTo} onChange={(e) => setSendTo(e.target.value)} className={`mt-1 ${field}`}>
            {audiences.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
          {!toEveryone && (
            <span className="mt-1 block text-sm text-muted">
              Only {toLabel} will see it, plus the board. Everyone else won&apos;t.
            </span>
          )}
        </label>
      ) : (
        <p className="text-[15px]">
          <input type="hidden" name="audience" value={sendTo} />
          <span className="font-semibold">Send to:</span> {toLabel}. Only they and the board will see it.
        </p>
      )}

      <label className="block">
        <span className="font-semibold">Title</span>
        <input
          name="title"
          required
          maxLength={120}
          className={`mt-1 ${field}`}
          placeholder={poll ? "e.g. Which weekend works for formal?" : "e.g. Dues are due Friday"}
        />
      </label>

      <label className="block">
        <span className="font-semibold">Details</span> <span className="text-muted">(optional)</span>
        <textarea name="body" rows={4} maxLength={2000} className={`mt-1 ${field} h-auto py-2`} />
      </label>

      {/* Add photos, files, links, a poll */}
      <div>
        <p className="font-semibold">Add to the post</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className={smallButton}
            onClick={() => photoInput.current?.click()}
            disabled={photos.length >= MAX_PHOTOS}
          >
            <PhotoIcon className="h-5 w-5 text-accent" /> Photos
          </button>
          <button
            type="button"
            className={smallButton}
            onClick={() => fileInput.current?.click()}
            disabled={files.length >= MAX_FILES}
          >
            <PaperclipIcon className="h-5 w-5 text-accent" /> File
          </button>
          <button
            type="button"
            className={smallButton}
            onClick={() => setLinks((l) => [...l, { label: "", url: "" }])}
            disabled={links.length >= MAX_LINKS}
          >
            <LinkIcon className="h-5 w-5 text-accent" /> Link
          </button>
          <button type="button" className={smallButton} onClick={() => setPoll(["", ""])} disabled={poll !== null}>
            <PollIcon className="h-5 w-5 text-accent" /> Poll
          </button>
        </div>
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = ""; // so picking the same one again still works
            void add("photo", picked);
          }}
        />
        <input
          ref={fileInput}
          type="file"
          accept={FILE_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            e.target.value = "";
            void add("file", picked);
          }}
        />
        {note && (
          <p role="alert" className="mt-2 text-[15px] text-red-700 dark:text-red-300">
            {note}
          </p>
        )}
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-4 gap-2" aria-label="Photos">
          {photos.map((u) => (
            <li key={u.key} className="relative aspect-square overflow-hidden rounded-xl bg-surface">
              {u.preview && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={u.preview} alt={u.name} className="h-full w-full object-cover" />
              )}
              {u.status !== "done" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-center text-xs font-semibold text-white">
                  {u.status === "uploading" ? <Spinner className="h-6 w-6" /> : "Didn't upload"}
                </span>
              )}
              <button
                type="button"
                onClick={() => remove(u)}
                aria-label={`Remove ${u.name}`}
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {files.length > 0 && (
        <ul className="space-y-2" aria-label="Files">
          {files.map((u) => (
            <li key={u.key} className="flex items-center gap-3 rounded-xl bg-surface py-1 pl-3">
              <FileIcon className="h-5 w-5 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{u.name}</span>
                <span className="block text-sm text-muted">
                  {u.status === "uploading" ? "Uploading…" : u.status === "failed" ? "Didn't upload" : fileSize(u.size)}
                </span>
              </span>
              {u.status === "uploading" && <Spinner className="h-5 w-5 shrink-0" />}
              <button type="button" onClick={() => remove(u)} aria-label={`Remove ${u.name}`} className={removeButton}>
                <XIcon className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {links.map((l, i) => (
        <fieldset key={i} aria-label="Link" className="rounded-xl bg-surface p-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Link</span>
            <button
              type="button"
              onClick={() => setLinks((all) => all.filter((_, j) => j !== i))}
              aria-label="Remove this link"
              className={`${removeButton} -my-2 -mr-2`}
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>
          <input
            value={l.url}
            onChange={(e) => setLinks((all) => all.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="partiful.com/e/..."
            aria-label="Link address"
            className={`mt-1 ${boxField}`}
          />
          <input
            value={l.label}
            onChange={(e) => setLinks((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
            maxLength={60}
            placeholder="Button name, like RSVP on Partiful (optional)"
            aria-label="Button name"
            className={`mt-2 ${boxField}`}
          />
        </fieldset>
      ))}

      {poll && (
        <fieldset aria-label="Poll" className="rounded-xl bg-surface p-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Poll</span>
            <button type="button" onClick={() => setPoll(null)} className="-my-2 h-11 px-1 font-semibold text-muted">
              Remove poll
            </button>
          </div>
          <p className="text-sm text-muted">
            The title is the question. Everyone gets one vote and can change it. They see totals, not who voted
            for what.
          </p>
          <ol className="mt-2 space-y-2">
            {poll.map((choice, i) => (
              <li key={i} className="flex items-center gap-1">
                <input
                  value={choice}
                  onChange={(e) => setPoll((p) => p && p.map((c, j) => (j === i ? e.target.value : c)))}
                  maxLength={80}
                  placeholder={`Choice ${i + 1}`}
                  aria-label={`Choice ${i + 1}`}
                  className={`${boxField}`}
                />
                {poll.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setPoll((p) => p && p.filter((_, j) => j !== i))}
                    aria-label={`Remove choice ${i + 1}`}
                    className={removeButton}
                  >
                    <XIcon className="h-5 w-5" />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {poll.length < MAX_OPTIONS && (
            <button
              type="button"
              onClick={() => setPoll((p) => p && [...p, ""])}
              className="mt-2 inline-flex h-11 items-center gap-1.5 font-semibold text-accent"
            >
              <PlusIcon className="h-5 w-5" /> Add a choice
            </button>
          )}
        </fieldset>
      )}

      <label className="flex items-start gap-3">
        <input name="notify" type="checkbox" defaultChecked className="mt-1 h-5 w-5 shrink-0 accent-navy" />
        <span>
          <span className="font-semibold">{toEveryone ? "Notify everyone" : `Notify ${toLabel}`}</span>
          <span className="block text-[15px] text-muted">
            {toEveryone ? "Sends a notification to every member's phone." : `Sends a notification to ${toLabel} only.`}{" "}
            Uncheck for small updates; the post still shows in the app.
          </span>
        </span>
      </label>

      {result && !result.ok && (
        <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[15px] text-red-700 dark:text-red-300">
          {result.error}
        </p>
      )}

      <div>
        <button type="submit" className={primaryButton} disabled={pending || uploading}>
          {pending ? (
            <>
              <Spinner /> Posting…
            </>
          ) : uploading ? (
            <>
              <Spinner /> Uploading…
            </>
          ) : (
            "Post announcement"
          )}
        </button>
        <button type="button" className={secondaryButton} disabled={pending} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
