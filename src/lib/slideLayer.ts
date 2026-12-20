// Lapisan bebas (editor slide bebas): menyimpan dan membaca kotak teks,
// gambar/video, dan bentuk per slide, sampul, atau penutup.

import type { BackgroundTarget } from "./slideBackground";
import type { LiveMedia, ServiceInput, SlideElement, SlideLayer, SlideLayers } from "./types";

/** "slide" = slide ini saja; "item" = semua slide butir ini. */
export type LayerScope = "slide" | "item";

/** Lapisan tanpa media yang sudah dibuka (bentuk yang disimpan ke database). */
export function storedLayer(layer: SlideLayer | null | undefined): SlideLayer | null {
  if (!layer || (!layer.hideText && layer.elements.length === 0)) return null;
  return {
    hideText: layer.hideText,
    elements: layer.elements.map((el) => {
      const copy = { ...el };
      delete copy.media;
      return copy;
    }),
  };
}

/** Membuka media tiap benda; benda gambar/video yang medianya hilang dibuang. */
export function resolveLayer(
  layer: SlideLayer | null | undefined,
  media: (id: number | null) => LiveMedia | null,
): SlideLayer | undefined {
  if (!layer) return undefined;
  const elements: SlideElement[] = [];
  for (const el of layer.elements) {
    if (el.kind !== "media") {
      elements.push(el);
      continue;
    }
    const m = media(el.mediaId ?? null);
    if (m) elements.push({ ...el, media: m });
  }
  return layer.hideText || elements.length ? { hideText: layer.hideText, elements } : undefined;
}

export function applySlideLayer(
  input: ServiceInput,
  target: BackgroundTarget,
  layer: SlideLayer | null,
  scope: LayerScope = "slide",
  slideCount = 1,
): ServiceInput {
  const value = storedLayer(layer);
  if (target.kind === "cover") return { ...input, coverLayer: value };
  if (target.kind === "closing") return { ...input, closingLayer: value };
  return {
    ...input,
    items: input.items.map((item) => {
      if (item.id !== target.itemId) return item;
      const map: SlideLayers = scope === "item" ? {} : { ...(item.slideLayers ?? {}) };
      const indices = scope === "item" ? Array.from({ length: Math.max(1, slideCount) }, (_, i) => i) : [target.index];
      for (const i of indices) {
        // Setiap slide mendapat salinan dengan id sendiri agar bisa diubah terpisah.
        if (value) map[String(i)] = i === target.index ? value : { ...value, elements: value.elements.map((e) => ({ ...e })) };
        else delete map[String(i)];
      }
      return { ...item, slideLayers: Object.keys(map).length ? map : null };
    }),
  };
}

/** Lapisan yang tersimpan untuk slide sasaran (null = tidak ada). */
export function currentLayer(
  service: {
    coverLayer?: SlideLayer | null;
    closingLayer?: SlideLayer | null;
    items: { id: number; slideLayers?: SlideLayers | null }[];
  },
  target: BackgroundTarget,
): SlideLayer | null {
  if (target.kind === "cover") return service.coverLayer ?? null;
  if (target.kind === "closing") return service.closingLayer ?? null;
  return service.items.find((i) => i.id === target.itemId)?.slideLayers?.[String(target.index)] ?? null;
}

let counter = 0;

/** Id pendek unik untuk benda baru. */
export function newElementId(): string {
  counter = (counter + 1) % 1000;
  return `e${Date.now().toString(36)}${counter.toString(36)}`;
}
