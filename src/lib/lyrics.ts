// Mengubah teks lirik menjadi slide.
//
// Format:
//   [V1]            <- penanda bagian (V=Bait, C=Reff, P=Pre-Reff, B=Bridge, ...)
//   baris lirik
//   baris lirik
//                   <- baris kosong = slide baru di bagian yang sama
//   baris lirik
//
// Urutan tampil (opsional), mis. "V1 C V2 C B C", mengulang bagian tanpa
// menulis ulang liriknya. Tanpa urutan, bagian tampil sesuai urutan tulis.

import type { SlideLayout } from "./types";
import { layoutOfSection } from "./sermon";
import { t } from "./i18n";

export interface Section {
  key: string;
  label: string;
  slides: string[];
}

export interface Slide {
  /** Posisi slide di deck, unik meski bagian diulang. */
  index: number;
  sectionKey: string;
  label: string;
  text: string;
  /** Keterangan kecil di bawah slide (mis. referensi ayat). */
  caption?: string;
  /** Bagian template; tanpa nilai = isi. */
  layout?: SlideLayout;
  /** Judul lagu di atas lirik (tanpa kata "Menyanyi"). */
  songTitle?: string;
  /** Nomor lagu, mis. "KJ 54". */
  songCode?: string;
  /** Latar khusus slide ini; tanpa nilai = latar deck. */
  look?: SlideLook;
  /** Lapisan bebas (editor slide bebas), media sudah dibuka. */
  layer?: import("./types").SlideLayer;
}

/** Latar khusus satu slide: foto/video, atau warna polos, atau (keduanya kosong) latar tema. */
export interface SlideLook {
  background: import("./types").LiveMedia | null;
  color: string | null;
}

const HEADER = /^\s*\[([^\]]+)\]\s*$/;

const SECTION_NAMES: Record<string, string> = {
  V: "Bait",
  C: "Reff",
  R: "Reff",
  P: "Pre-Reff",
  PC: "Pre-Reff",
  B: "Bridge",
  I: "Intro",
  E: "Ending",
  T: "Tag",
};

/** Kelompok warna bagian lagu: Bait, Reff, Pre-Reff, Bridge, atau lainnya (Intro/Ending/Tag). */
export type SectionGroup = "verse" | "chorus" | "prechorus" | "bridge" | "other";

const GROUP_OF: Record<string, SectionGroup> = {
  V: "verse",
  C: "chorus",
  R: "chorus",
  P: "prechorus",
  PC: "prechorus",
  B: "bridge",
  I: "other",
  E: "other",
  T: "other",
};

/** null bila penanda bukan bagian lagu yang dikenal (mis. "cover", "3:16"). */
export function sectionGroup(key: string | null | undefined): SectionGroup | null {
  const match = /^([A-Za-z]+)\s*\d*$/.exec((key ?? "").trim());
  return match ? (GROUP_OF[match[1].toUpperCase()] ?? null) : null;
}

/** Penanda bagian yang ada di lirik, sesuai urutan pertama kali muncul (untuk editor urutan). */
export function sectionKeys(lyrics: string): { key: string; label: string; lines: number }[] {
  const seen = new Map<string, { key: string; label: string; lines: number }>();
  for (const section of parseSections(lyrics)) {
    const id = normalizeKey(section.key);
    if (!section.key || seen.has(id)) continue;
    const lines = section.slides.join("\n").split("\n").length;
    seen.set(id, { key: section.key, label: section.label, lines });
  }
  return [...seen.values()];
}

export function sectionLabel(key: string): string {
  const match = /^([A-Za-z]+)\s*(\d*)$/.exec(key.trim());
  if (!match) return key;
  const name = SECTION_NAMES[match[1].toUpperCase()];
  if (!name) return key;
  return match[2] ? `${t(name)} ${match[2]}` : t(name);
}

function normalizeKey(key: string): string {
  return key.replace(/\s+/g, "").toUpperCase();
}

/**
 * Memecah lirik menjadi bagian. `maxLines` > 0 memecah slide yang terlalu
 * panjang agar teks tetap besar dan terbaca dari belakang ruangan.
 */
/** Baris jarak dari Shift+Enter (lihat SPACER di richDoc.ts): tampak kosong, tetap di slide yang sama. */
export function isSpacerLine(line: string): boolean {
  return line.includes("\u200b") && line.replace(/\u200b/g, "").trim() === "";
}

export function parseSections(lyrics: string, maxLines = 0): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    if (!current) {
      current = { key: "", label: "", slides: [] };
      sections.push(current);
    }
    // Baris jarak (Shift+Enter) tidak dihitung sebagai baris lirik.
    const real = buffer.flatMap((line, i) => (isSpacerLine(line) ? [] : [i]));
    if (!real.length) {
      buffer = [];
      return;
    }
    // Slide khusus (khotbah, puji-pujian) tidak pernah dipecah per jumlah baris.
    const limit = layoutOfSection(current.key) ? 0 : maxLines;
    // Dibagi merata: 5 baris dengan batas 4 menjadi 3 + 2, bukan 4 + 1.
    const parts = limit > 0 ? Math.ceil(real.length / limit) : 1;
    const base = Math.floor(real.length / parts);
    const extra = real.length % parts;
    let used = 0;
    for (let i = 0; i < parts; i++) {
      const size = base + (i < extra ? 1 : 0);
      // Baris jarak di awal slide pertama dan akhir slide terakhir tetap; yang jatuh di batas pecahan dibuang.
      const from = i === 0 ? 0 : real[used];
      const to = i === parts - 1 ? buffer.length : real[used + size - 1] + 1;
      current.slides.push(buffer.slice(from, to).join("\n"));
      used += size;
    }
    buffer = [];
  };

  for (const rawLine of lyrics.replace(/\r\n?/g, "\n").split("\n")) {
    const header = HEADER.exec(rawLine);
    if (header) {
      flush();
      const key = header[1].trim();
      current = { key, label: sectionLabel(key), slides: [] };
      sections.push(current);
    } else if (rawLine.trim() === "") {
      // Slide khusus (khotbah, puji-pujian) selalu satu slide: baris kosong tidak memecah.
      if (!(current && layoutOfSection(current.key))) flush();
    } else {
      buffer.push(rawLine.trim());
    }
  }
  flush();

  return sections.filter((s) => s.slides.length > 0);
}

export function parseSequence(sequence: string | null | undefined): string[] {
  return (sequence ?? "").split(/[\s,]+/).filter(Boolean);
}

/** Penanda di kolom urutan yang tidak ada di lirik (untuk peringatan editor). */
export function unknownSequenceKeys(lyrics: string, sequence: string | null | undefined): string[] {
  const known = new Set(parseSections(lyrics).map((s) => normalizeKey(s.key)));
  return parseSequence(sequence).filter((token) => !known.has(normalizeKey(token)));
}

export function buildSlides(
  lyrics: string,
  sequence?: string | null,
  maxLines = 0,
): Slide[] {
  const sections = parseSections(lyrics, maxLines);
  const byKey = new Map<string, Section>();
  for (const section of sections) {
    const key = normalizeKey(section.key);
    if (!byKey.has(key)) byKey.set(key, section);
  }

  const tokens = parseSequence(sequence);
  const ordered = tokens.length
    ? tokens.map((t) => byKey.get(normalizeKey(t))).filter((s): s is Section => !!s)
    : sections;

  const slides: Slide[] = [];
  for (const section of ordered) {
    section.slides.forEach((text, i) => {
      const part = section.slides.length > 1 ? ` (${i + 1}/${section.slides.length})` : "";
      slides.push({
        index: slides.length,
        sectionKey: section.key,
        label: section.label ? section.label + part : `Slide ${slides.length + 1}`,
        text,
      });
    });
  }
  return slides;
}

/**
 * Menyusun kembali isi butir dari daftar slide (setelah satu slide dihapus atau
 * diubah). Penanda bagian [V1] ditulis lagi agar label slide tetap sama.
 * Urutan tampil tidak dipakai lagi: hasilnya sudah dalam urutan slide.
 */
export function slidesToBody(slides: Pick<Slide, "sectionKey" | "text">[]): string {
  const parts: string[] = [];
  let previous = "";
  for (const slide of slides) {
    const text = slide.text.replace(/\r\n?/g, "\n").trim();
    if (!text) continue;
    const key = slide.sectionKey && slide.sectionKey !== "image" ? slide.sectionKey : "";
    parts.push(key && key !== previous ? `[${key}]\n${text}` : text);
    if (key) previous = key;
  }
  return parts.join("\n\n");
}

/** Satu bait/bagian lagu yang bisa dipilih saat menambahkan lagu ke ibadah. */
export interface SongPart {
  key: string;
  label: string;
  text: string;
}

/**
 * Bagian lagu sesuai urutan tayang: bagian berpenanda ([V1], [C]) satu per
 * kemunculan; lirik tanpa penanda dipecah per paragraf (baris kosong).
 */
export function songParts(lyrics: string, sequence?: string | null): SongPart[] {
  const sections = parseSections(lyrics);
  const byKey = new Map<string, Section>();
  for (const section of sections) {
    const key = normalizeKey(section.key);
    if (!byKey.has(key)) byKey.set(key, section);
  }
  const tokens = parseSequence(sequence);
  const ordered = tokens.length ? tokens.map((tk) => byKey.get(normalizeKey(tk))).filter((s): s is Section => !!s) : sections;
  const parts: SongPart[] = [];
  for (const section of ordered) {
    if (section.key) {
      parts.push({ key: section.key, label: section.label || section.key, text: section.slides.join("\n\n") });
    } else {
      for (const text of section.slides) parts.push({ key: "", label: t("Bagian {n}", { n: parts.length + 1 }), text });
    }
  }
  return parts;
}

/**
 * Lagu dari bagian yang dipilih. null = semua bagian (lagu utuh, tanpa perubahan).
 * Bila semua bagian berpenanda, cukup urutan tayang (lagu tetap terhubung ke
 * pustaka); bila tidak, isi butir ditulis dari bagian terpilih.
 */
export function pickSongParts(
  parts: SongPart[],
  picked: Iterable<number>,
  /** Selalu tulis isi butir (mis. lirik internet yang mungkin berbeda dari salinan di pustaka). */
  asBody = false,
): { sequence: string | null; body: string } | null {
  const chosen = [...new Set(picked)].filter((i) => i >= 0 && i < parts.length).sort((a, b) => a - b);
  if (chosen.length === 0 || chosen.length === parts.length) return null;
  const list = chosen.map((i) => parts[i]);
  if (!asBody && list.every((p) => p.key)) return { sequence: list.map((p) => p.key.replace(/\s+/g, "")).join(" "), body: "" };
  return { sequence: null, body: list.map((p) => (p.key ? `[${p.key}]\n${p.text}` : p.text)).join("\n\n") };
}

/**
 * Pilihan dengan mouse seperti di daftar file: klik = hanya itu, Ctrl/Cmd+klik
 * = tambah/buang, Shift+klik = rentang dari klik terakhir.
 */
export function nextSelection(
  current: ReadonlySet<number>,
  index: number,
  mods: { ctrl: boolean; shift: boolean },
  anchor: number | null,
): Set<number> {
  if (mods.shift && anchor !== null) {
    const next = mods.ctrl ? new Set(current) : new Set<number>();
    const [from, to] = anchor < index ? [anchor, index] : [index, anchor];
    for (let i = from; i <= to; i++) next.add(i);
    return next;
  }
  if (mods.ctrl) {
    const next = new Set(current);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    return next;
  }
  return current.size === 1 && current.has(index) ? new Set() : new Set([index]);
}
