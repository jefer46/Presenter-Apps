// Foto/video dari pustaka media: URL untuk webview dan pembuatan gambar kecil.

import { convertFileSrc } from "./bridge";
import type { LiveMedia, Media } from "./types";
import { t } from "./i18n";

/** Ekstensi yang diterima (sama dengan media.rs). */
export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "bmp"];
export const VIDEO_EXTENSIONS = ["mp4", "m4v", "webm"];
/** Sama dengan audio.rs. */
export const AUDIO_EXTENSIONS = ["mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac"];

export function mediaUrl(path: string): string {
  return convertFileSrc(path);
}

export function toLiveMedia(
  media: Media,
  options: { sound?: boolean; loop?: boolean; fit?: "cover" | "contain"; dim?: number } = {},
): LiveMedia {
  return {
    kind: media.kind,
    src: mediaUrl(media.path),
    poster: media.thumbPath ? mediaUrl(media.thumbPath) : null,
    dim: options.dim ?? media.dim,
    fit: options.fit ?? "cover",
    sound: options.sound ?? false,
    loop: options.loop ?? true,
  };
}

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 270;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t("Gambar tidak bisa dibuka")));
    img.src = src;
  });
}

/** Mengambil satu bingkai video (detik ke-1, atau sepertiga durasi bila lebih pendek). */
function loadVideoFrame(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.preload = "auto";
    const fail = () => reject(new Error(t("Video tidak bisa diputar. Gunakan MP4 (H.264) atau WEBM.")));
    const timer = setTimeout(fail, 15000);
    video.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(1, (video.duration || 3) / 3);
    };
    video.onseeked = () => {
      clearTimeout(timer);
      resolve(video);
    };
    video.src = src;
  });
}

/** Gambar kecil JPEG 480×270 (dipotong memenuhi bingkai 16:9). */
export async function makeThumbnail(media: Media): Promise<Uint8Array> {
  const src = mediaUrl(media.path);
  const source = media.kind === "video" ? await loadVideoFrame(src) : await loadImage(src);
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!width || !height) throw new Error(t("Ukuran media tidak terbaca"));

  const canvas = document.createElement("canvas");
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Canvas tidak tersedia"));
  const scale = Math.max(THUMB_WIDTH / width, THUMB_HEIGHT / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(source, (THUMB_WIDTH - w) / 2, (THUMB_HEIGHT - h) / 2, w, h);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error(t("Gagal membuat gambar kecil"));
  return new Uint8Array(await blob.arrayBuffer());
}
