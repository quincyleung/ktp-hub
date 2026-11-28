// What an announcement can carry besides text: photos, files, links, and a poll.
// Shared by the post form (in the browser) and the server, which checks again.

export const MAX_PHOTOS = 4;
export const MAX_FILES = 4;
export const MAX_LINKS = 4;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MAX_BYTES = 10 * 1024 * 1024; // 10 MB, also set on the Storage bucket

/** Photos are shrunk to this many pixels on the long side before uploading. */
export const PHOTO_MAX_SIDE = 1600;

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export const FILE_TYPES = [
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

/** For the file picker. */
export const FILE_ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv";

const BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** A file's type, from its name when the phone doesn't say (some do that for Office files). */
export const fileType = (file: { name: string; type: string }) =>
  file.type || BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""] || "";

export type UploadKind = "photo" | "file";

/** A photo or file the board uploaded while writing a post. */
export type Upload = { kind: UploadKind; path: string; name: string };

export type LinkItem = { label: string; url: string };

/** https:// links only (http is upgraded); adds https:// when it's left off. */
export function cleanUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** What a link shows when the board doesn't give it a label: "partiful.com". */
export const linkLabel = (link: LinkItem) => link.label || new URL(link.url).hostname.replace(/^www\./, "");

/** "2.3 MB", "340 KB" */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "PDF", "Word", "Slides"… for a file's badge. */
export function fileKind(mime: string, name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (mime === "application/pdf" || ext === "pdf") return "PDF";
  if (/word/.test(mime) || ext === "doc" || ext === "docx") return "Word";
  if (/presentation|powerpoint/.test(mime) || ext === "ppt" || ext === "pptx") return "Slides";
  if (/sheet|excel/.test(mime) || ext === "xls" || ext === "xlsx" || ext === "csv") return "Sheet";
  return "File";
}
