// File ibadah .rwp: menyimpan satu tata ibadah agar bisa dibuka di komputer lain.
//
// Isi dokumen (JSON di dalam arsip; arsip dan media diurus Rust, src-tauri/src/rwp.rs):
// - ibadah lengkap (butir, gaya, latar, lapisan editor bebas);
// - lirik lagu dari pustaka, supaya lagu tetap tampil walau belum ada di
//   komputer tujuan (lalu disimpan ke daftar lagu di sana);
// - teks ayat Alkitab, dipakai bila komputer tujuan belum punya Alkitab;
// - nama tema. Tema Saya tidak ikut: bila tidak ada di komputer tujuan
//   (dicocokkan dari namanya), ibadah memakai latar hitam polos;
// - foto/video unggahan yang dipakai ibadah (disalin ke pustaka media tujuan).

import type { Deck } from "./deck";
import { slidesToBody } from "./lyrics";
import { BLACK_THEME_ID, THEMES } from "./themes";
import type {
  CustomTheme,
  Service,
  ServiceInput,
  ServiceItem,
  ServiceItemInput,
  SlideBackground,
  SlideBackgrounds,
  SlideLayer,
  SlideLayers,
  SongInput,
} from "./types";
import { CUSTOM_PREFIX } from "./customThemes";

export const RWP_EXTENSION = "rwp";

export interface RwpSong extends SongInput {
  id: number;
}

export interface RwpDocument {
  format?: string;
  version?: number;
  /** Aplikasi dan versinya yang membuat file. */
  app?: string;
  savedAt?: string;
  service: ServiceInput;
  songs: RwpSong[];
  theme: { id: string | null; name: string | null; custom: boolean };
  /** Teks ayat per butir Alkitab (indeks butir → isi), bila Alkitab tidak ada di tujuan. */
  bible: Record<string, string>;
  media?: { id: number; name: string; file: string; dim?: number }[];
}

// ---------- Media yang dipakai ibadah ----------

function backgroundMedia(bg: SlideBackground | null | undefined, out: Set<number>) {
  if (bg?.kind === "media") out.add(bg.mediaId);
}

function layerMedia(layer: SlideLayer | null | undefined, out: Set<number>) {
  for (const el of layer?.elements ?? []) if (el.mediaId != null) out.add(el.mediaId);
}

/** Semua id media unggahan yang dipakai ibadah (latar, latar per slide, lapisan bebas). */
export function serviceMediaIds(service: Pick<Service, "backgroundId" | "coverBackground" | "closingBackground" | "coverLayer" | "closingLayer"> & {
  items: Pick<ServiceItem, "backgroundId" | "slideBackgrounds" | "slideLayers">[];
}): number[] {
  const out = new Set<number>();
  if (service.backgroundId != null) out.add(service.backgroundId);
  backgroundMedia(service.coverBackground, out);
  backgroundMedia(service.closingBackground, out);
  layerMedia(service.coverLayer, out);
  layerMedia(service.closingLayer, out);
  for (const item of service.items) {
    if (item.backgroundId != null) out.add(item.backgroundId);
    for (const bg of Object.values(item.slideBackgrounds ?? {})) backgroundMedia(bg, out);
    for (const layer of Object.values(item.slideLayers ?? {})) layerMedia(layer, out);
  }
  return [...out];
}

// ---------- Menyimpan ----------

/** Dokumen .rwp dari ibadah yang terbuka. */
export function buildRwpDocument(
  service: Service,
  options: { bibleDecks?: Map<number, Deck>; customThemes?: CustomTheme[]; appVersion?: string | null } = {},
): RwpDocument {
  const songs = new Map<number, RwpSong>();
  const bible: Record<string, string> = {};
  const items: ServiceItemInput[] = service.items.map((item, index) => {
    if (item.songId != null && item.song) {
      const s = item.song;
      songs.set(s.id, { id: s.id, title: s.title, book: s.book, number: s.number, author: s.author, lyrics: s.lyrics, sequence: s.sequence });
    }
    if (item.kind === "bible") {
      const deck = options.bibleDecks?.get(item.id);
      if (deck) bible[String(index)] = slidesToBody(deck.slides);
    }
    return {
      kind: item.kind,
      title: item.title,
      subtitle: item.subtitle,
      body: item.body,
      songId: item.songId,
      sequence: item.sequence,
      backgroundId: item.backgroundId,
      style: item.style,
      slideBackgrounds: item.slideBackgrounds ?? null,
      slideLayers: item.slideLayers ?? null,
    };
  });
  const custom = !!service.theme?.startsWith(CUSTOM_PREFIX);
  const themeName = custom
    ? options.customThemes?.find((t) => `${CUSTOM_PREFIX}${t.id}` === service.theme)?.name ?? null
    : THEMES.find((t) => t.id === service.theme)?.name ?? null;
  return {
    app: `RISEN Worship Presenter${options.appVersion ? ` ${options.appVersion}` : ""}`,
    savedAt: new Date().toISOString(),
    service: {
      title: service.title,
      date: service.date,
      theme: service.theme,
      coverText: service.coverText,
      coverCaption: service.coverCaption ?? null,
      closingText: service.closingText,
      backgroundId: service.backgroundId,
      coverStyle: service.coverStyle,
      closingStyle: service.closingStyle,
      coverBackground: service.coverBackground ?? null,
      closingBackground: service.closingBackground ?? null,
      coverLayer: service.coverLayer ?? null,
      closingLayer: service.closingLayer ?? null,
      items,
    },
    songs: [...songs.values()],
    theme: { id: service.theme, name: themeName, custom },
    bible,
  };
}

/** Nama file yang disarankan, mis. "2026-12-27 Ibadah Natal.rwp". */
export function rwpFileName(service: Pick<Service, "title" | "date">): string {
  const base = [service.date, service.title].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${base || "Ibadah"}.${RWP_EXTENSION}`;
}

// ---------- Membuka ----------

export interface RestoreContext {
  /** Id media di file → id media yang sudah disalin ke komputer ini. */
  media: Map<number, number>;
  /** Id lagu di file → id lagu di daftar lagu komputer ini (dan apakah liriknya sama). */
  songs: Map<number, { id: number; sameLyrics: boolean }>;
  customThemes: CustomTheme[];
  /** Komputer ini punya Alkitab terpasang. */
  hasBible: boolean;
}

function mapBackground(bg: SlideBackground | null | undefined, media: Map<number, number>): SlideBackground | null {
  if (!bg) return null;
  if (bg.kind !== "media") return bg;
  const id = media.get(bg.mediaId);
  // Media tidak ikut di file: kembali ke latar tema.
  return id != null ? { kind: "media", mediaId: id } : { kind: "theme" };
}

function mapLayer(layer: SlideLayer | null | undefined, media: Map<number, number>): SlideLayer | null {
  if (!layer) return null;
  return {
    ...layer,
    elements: layer.elements
      .map((el) => {
        if (el.mediaId == null) return el;
        const id = media.get(el.mediaId);
        return id != null ? { ...el, mediaId: id, media: undefined } : null;
      })
      .filter((el): el is NonNullable<typeof el> => el !== null),
  };
}

function mapRecord<T, U>(record: Record<string, T> | null | undefined, fn: (value: T) => U | null): Record<string, U> | null {
  if (!record) return null;
  const out: Record<string, U> = {};
  for (const [k, v] of Object.entries(record)) {
    const mapped = fn(v);
    if (mapped !== null) out[k] = mapped;
  }
  return Object.keys(out).length ? out : null;
}

/** Tema untuk komputer ini: bawaan tetap; Tema Saya dicocokkan dari namanya, bila tidak ada → latar hitam. */
export function restoreTheme(doc: Pick<RwpDocument, "theme" | "service">, customThemes: CustomTheme[]): { theme: string | null; missing: boolean } {
  const id = doc.service.theme ?? null;
  if (!id) return { theme: null, missing: false };
  if (!id.startsWith(CUSTOM_PREFIX)) {
    return THEMES.some((t) => t.id === id) ? { theme: id, missing: false } : { theme: BLACK_THEME_ID, missing: true };
  }
  const name = doc.theme?.name?.trim().toLowerCase();
  const local = name ? customThemes.find((t) => t.name.trim().toLowerCase() === name) : undefined;
  return local ? { theme: `${CUSTOM_PREFIX}${local.id}`, missing: false } : { theme: BLACK_THEME_ID, missing: true };
}

/** Ibadah dari dokumen .rwp, dengan id media/lagu/tema komputer ini. */
export function restoreService(doc: RwpDocument, ctx: RestoreContext): { service: ServiceInput; themeMissing: boolean } {
  const s = doc.service;
  const { theme, missing } = restoreTheme(doc, ctx.customThemes);
  const songsById = new Map(doc.songs.map((song) => [song.id, song]));
  const items: ServiceItemInput[] = s.items.map((item, index) => {
    const base: ServiceItemInput = {
      kind: item.kind,
      title: item.title,
      subtitle: item.subtitle ?? null,
      body: item.body ?? "",
      songId: null,
      sequence: item.sequence ?? null,
      backgroundId: item.backgroundId != null ? ctx.media.get(item.backgroundId) ?? null : null,
      style: item.style ?? null,
      slideBackgrounds: mapRecord<SlideBackground, SlideBackground>(item.slideBackgrounds as SlideBackgrounds | null, (bg) => mapBackground(bg, ctx.media)),
      slideLayers: mapRecord<SlideLayer, SlideLayer>(item.slideLayers as SlideLayers | null, (layer) => mapLayer(layer, ctx.media)),
    };
    if (item.kind === "song" && item.songId != null) {
      const local = ctx.songs.get(item.songId);
      const song = songsById.get(item.songId);
      if (local) {
        base.songId = local.id;
        // Lagu dengan judul sama tapi lirik berbeda di komputer ini: lirik dari file dipakai untuk ibadah ini.
        if (!base.body.trim() && !local.sameLyrics && song) base.body = song.lyrics;
      } else if (!base.body.trim() && song) {
        base.body = song.lyrics;
      }
    }
    if (item.kind === "bible" && !ctx.hasBible) {
      const text = doc.bible?.[String(index)];
      if (text?.trim()) {
        // Belum ada Alkitab di komputer ini: ayat dari file menjadi slide teks.
        return { ...base, kind: "text", subtitle: base.subtitle || base.body || null, body: text };
      }
    }
    return base;
  });
  return {
    themeMissing: missing,
    service: {
      title: s.title?.trim() || "Ibadah",
      date: s.date ?? null,
      theme,
      coverText: s.coverText ?? null,
      coverCaption: s.coverCaption ?? null,
      closingText: s.closingText ?? null,
      backgroundId: s.backgroundId != null ? ctx.media.get(s.backgroundId) ?? null : null,
      coverStyle: s.coverStyle ?? null,
      closingStyle: s.closingStyle ?? null,
      coverBackground: mapBackground(s.coverBackground, ctx.media),
      closingBackground: mapBackground(s.closingBackground, ctx.media),
      coverLayer: mapLayer(s.coverLayer, ctx.media),
      closingLayer: mapLayer(s.closingLayer, ctx.media),
      items,
    },
  };
}
