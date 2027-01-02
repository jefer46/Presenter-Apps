// Butir ibadah berupa foto/video utuh. `backgroundId` = media di pustaka,
// `body` = pilihan putar (JSON).

import type { LiveMedia, Media, ServiceItemInput } from "./types";
import { toLiveMedia } from "./media";

export interface MediaItemOptions {
  /** Video diputar dengan suara. */
  sound: boolean;
  /** Video diulang terus. */
  loop: boolean;
  /** "contain" = utuh, "cover" = memenuhi layar (tepinya bisa terpotong). */
  fit: "contain" | "cover";
}

export const DEFAULT_MEDIA_ITEM: MediaItemOptions = { sound: true, loop: false, fit: "contain" };

export function parseMediaItem(body: string): MediaItemOptions {
  try {
    const v = JSON.parse(body || "{}") as Partial<MediaItemOptions> | null;
    return {
      sound: typeof v?.sound === "boolean" ? v.sound : DEFAULT_MEDIA_ITEM.sound,
      loop: typeof v?.loop === "boolean" ? v.loop : DEFAULT_MEDIA_ITEM.loop,
      fit: v?.fit === "cover" ? "cover" : "contain",
    };
  } catch {
    return DEFAULT_MEDIA_ITEM;
  }
}

export function mediaItemInput(media: Pick<Media, "id" | "name">): ServiceItemInput {
  return { kind: "media", title: media.name, body: JSON.stringify(DEFAULT_MEDIA_ITEM), backgroundId: media.id };
}

/** Media butir siap tayang; null bila file-nya tidak ada (lagi) di pustaka. */
export function mediaItemBackground(media: Media | undefined, body: string): LiveMedia | null {
  if (!media || media.missing) return null;
  const o = parseMediaItem(body);
  return toLiveMedia(media, { sound: media.kind === "video" && o.sound, loop: o.loop, fit: o.fit, dim: 0 });
}
