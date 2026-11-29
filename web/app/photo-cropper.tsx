"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Cropper, { type Area } from "react-easy-crop";
import { Spinner } from "./spinner";

const SIZE = 512; // pixels: the saved photo is this square
const MAX_ZOOM = 4;

/** Draws the part inside the circle as a square JPEG. */
async function cropToFile(src: string, area: Area): Promise<File> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, SIZE, SIZE);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("Couldn't make the photo");
  return new File([blob], "profile.jpg", { type: "image/jpeg" });
}

// Full screen over the app, like a phone's own photo crop: drag to move, pinch
// or use the slider to zoom, inside a circle the same shape as the avatar.
export default function PhotoCropper({
  src,
  onCancel,
  onDone,
}: {
  src: string; // an object URL for the picked photo
  onCancel: () => void;
  onDone: (file: File) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(false);

  // The page underneath shouldn't scroll while adjusting; Escape cancels.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  async function use() {
    if (!area) return;
    setWorking(true);
    setError(false);
    try {
      onDone(await cropToFile(src, area));
    } catch (err) {
      console.error("Cropping the photo failed:", err);
      setError(true);
      setWorking(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-title"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      <p id="crop-title" className="px-4 pb-3 pt-[calc(env(safe-area-inset-top)+1rem)] text-center font-semibold">
        Move and zoom
      </p>
      <div className="relative min-h-0 flex-1">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          maxZoom={MAX_ZOOM}
          aspect={1}
          cropShape="round"
          showGrid={false}
          zoomSpeed={0.5}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, pixels) => setArea(pixels)}
        />
      </div>
      <div className="px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4">
        <label className="flex items-center gap-3">
          <span className="text-sm text-white/70" aria-hidden="true">
            −
          </span>
          <span className="sr-only">Zoom</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-8 min-w-0 flex-1 accent-white"
          />
          <span className="text-lg text-white/70" aria-hidden="true">
            +
          </span>
        </label>
        <p className="mt-1 text-center text-sm text-white/70">
          {error ? "That photo couldn't be cropped. Try a different one." : "Drag to move. Pinch or slide to zoom."}
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="h-12 flex-1 rounded-xl bg-white/15 font-semibold transition active:opacity-80 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void use()}
            disabled={working || !area}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-black transition active:opacity-80 disabled:opacity-60"
          >
            {working ? <Spinner className="h-4 w-4" /> : "Use photo"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
