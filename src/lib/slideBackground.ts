// Menerapkan latar khusus (tema, warna polos, foto/video) ke satu slide atau
// ke banyak slide sekaligus, sebagai perubahan pada data ibadah.

import type { ServiceInput, ServiceItemInput, SlideBackground, SlideBackgrounds, SlideStyle } from "./types";

/** Slide yang sedang diedit. `index` = nomor slide yang tampil (mulai 0). */
export type BackgroundTarget = { kind: "item"; itemId: number; index: number } | { kind: "cover" } | { kind: "closing" };

/**
 * Cakupan: hanya slide ini, semua slide kecuali sampul, atau semua slide
 * termasuk sampul.
 */
export type BackgroundScope = "slide" | "items" | "all";

function withoutColor(style: SlideStyle | null | undefined): SlideStyle | null {
  if (!style) return null;
  const rest = { ...style };
  delete rest.background;
  return Object.values(rest).some((v) => v != null) ? rest : null;
}

function cleanMap(map: SlideBackgrounds): SlideBackgrounds | null {
  return Object.keys(map).length ? map : null;
}

/**
 * `value` null = kembali ke bawaan (hapus latar khusus). Latar foto/video
 * untuk banyak slide dipasang sebagai latar ibadah; warna dipasang per butir.
 */
export function applySlideBackground(
  input: ServiceInput,
  target: BackgroundTarget,
  value: SlideBackground | null,
  scope: BackgroundScope,
): ServiceInput {
  if (scope === "slide") {
    if (target.kind === "cover") return { ...input, coverBackground: value };
    if (target.kind === "closing") return { ...input, closingBackground: value };
    return {
      ...input,
      items: input.items.map((item) => {
        if (item.id !== target.itemId) return item;
        const map = { ...(item.slideBackgrounds ?? {}) };
        if (value) map[String(target.index)] = value;
        else delete map[String(target.index)];
        return { ...item, slideBackgrounds: cleanMap(map) };
      }),
    };
  }

  const withCover = scope === "all";
  // Sampul yang selama ini ikut latar ibadah dipertahankan bila latar ibadah berubah.
  const keepCover = (nextServiceBg: number | null): SlideBackground | null => {
    if (input.coverBackground || (input.backgroundId ?? null) === nextServiceBg) return input.coverBackground ?? null;
    return input.backgroundId != null ? { kind: "media", mediaId: input.backgroundId } : { kind: "theme" };
  };
  const items = (map: (item: ServiceItemInput) => ServiceItemInput) =>
    // Butir foto/video: `backgroundId` adalah isinya, bukan latar.
    input.items.map((item) => (item.kind === "media" ? item : map({ ...item, slideBackgrounds: null })));

  if (!value) {
    return {
      ...input,
      coverBackground: withCover ? null : input.coverBackground,
      closingBackground: null,
      items: items((item) => ({ ...item, style: withoutColor(item.style) })),
    };
  }
  if (value.kind === "color") {
    return {
      ...input,
      coverBackground: withCover ? value : input.coverBackground,
      closingBackground: value,
      items: items((item) => ({
        ...item,
        backgroundId: null,
        style: { ...(withoutColor(item.style) ?? {}), background: value.color },
      })),
    };
  }
  const serviceBg = value.kind === "media" ? value.mediaId : null;
  return {
    ...input,
    backgroundId: serviceBg,
    coverBackground: withCover ? null : keepCover(serviceBg),
    closingBackground: null,
    items: items((item) => ({ ...item, backgroundId: null, style: withoutColor(item.style) })),
  };
}

/** Geser nomor latar (atau lapisan) per slide setelah slide `removed` dihapus. */
export function shiftAfterDelete<T>(map: Record<string, T> | null | undefined, removed: number): Record<string, T> | null {
  if (!map) return null;
  const out: Record<string, T> = {};
  for (const [key, bg] of Object.entries(map)) {
    const i = Number(key);
    if (i < removed) out[key] = bg;
    else if (i > removed) out[String(i - 1)] = bg;
  }
  return Object.keys(out).length ? out : null;
}

/** Latar khusus yang sedang terpasang pada slide sasaran (null = bawaan). */
export function currentBackground(
  service: { coverBackground?: SlideBackground | null; closingBackground?: SlideBackground | null; items: { id: number; slideBackgrounds?: SlideBackgrounds | null }[] },
  target: BackgroundTarget,
): SlideBackground | null {
  if (target.kind === "cover") return service.coverBackground ?? null;
  if (target.kind === "closing") return service.closingBackground ?? null;
  return service.items.find((i) => i.id === target.itemId)?.slideBackgrounds?.[String(target.index)] ?? null;
}
