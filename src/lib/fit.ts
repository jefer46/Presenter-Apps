// Ukuran huruf slide isi dan pemecahan slide berdasarkan ukuran huruf minimum.
// Dipakai bersama oleh SlideRenderer (menghitung ukuran) dan pembentuk deck
// (memecah slide yang akan tampil terlalu kecil), agar keduanya selalu sepakat.

import { defaultSlideFont, fontByName, minFontCqh, slideWidth, uniformFontCqh } from "./display";
import type { Deck } from "./deck";
import { isSpacerLine, type Slide } from "./lyrics";
import { splitRole, type RoleKind } from "./roles";
import { splitLongText } from "./text";
import { splitInline, stripInline } from "./richText";
import { textWidthFactor, themeById } from "./themes";
import { customLook } from "./customThemes";

export interface Line {
  text: string;
  role?: string;
  roleKind?: RoleKind;
  people?: boolean;
  heading?: boolean;
}

// Keterangan sikap jemaat, mis. "Jemaat berdiri", "Umat dimohon duduk".
const POSTURE = String.raw`(?:jemaat|umat)\s+(?:(?:di)?mohon\s+|diminta\s+|silakan\s+)?(?:berdiri|duduk)`;
const POSTURE_LINE = new RegExp(String.raw`^\*?\(?\s*(${POSTURE})\s*\)?\.?\*?$`, "i");
const POSTURE_INLINE = new RegExp(String.raw`(\*?)\(\s*(${POSTURE})\s*\)(\*?)`, "gi");

/**
 * Keterangan sikap jemaat tampil dalam kurung dan miring: "Jemaat berdiri" →
 * "*(Jemaat berdiri)*". Hanya tampilan; teks yang tersimpan tidak diubah.
 */
export function stylePosture(text: string): string {
  const whole = POSTURE_LINE.exec(text.trim());
  if (whole) return `*(${whole[1]})*`;
  return text.replace(POSTURE_INLINE, (m, open: string, note: string, close: string) => (open && close ? m : `*(${note})*`));
}

export function parseLine(raw: string): Line {
  if (raw.startsWith("# ")) return { text: stylePosture(raw.slice(2)), heading: true };
  const r = splitRole(raw);
  if (r) return { text: r.text, role: r.role, roleKind: r.kind, people: r.kind !== "leader" };
  return { text: stylePosture(raw) };
}

/** Tinggi teks (cqh) bila semua baris ditulis dengan ukuran `size`, termasuk baris yang membungkus. */
function textHeight(lines: Line[], size: number, charWidth: number): number {
  const charsPerRow = (0.88 * slideWidth()) / (charWidth * size);
  let height = 0;
  for (const line of lines) {
    const scale = line.heading ? 1.2 : 1;
    const length = stripInline(line.text).length + (line.role ? 4 : 0);
    height += Math.max(1, Math.ceil((length * scale) / charsPerRow)) * 1.25 * size * scale;
  }
  return height;
}

/**
 * Ukuran huruf terbesar (cqh) agar semua baris muat di area isi (88% lebar
 * slide, setinggi `availableHeight`).
 */
export function fitSize(lines: Line[], availableHeight: number, charWidth: number, maxSize: number): number {
  for (let size = maxSize; size > 2; size -= 0.25) {
    if (textHeight(lines, size, charWidth) <= availableHeight) return size;
  }
  return 2;
}

/** Tema Saya dengan teks di kiri/kanan. */
export function sideText(themeId: string): boolean {
  const pos = customLook(themeId)?.config.position;
  return pos === "left" || pos === "right";
}

export interface SongTitleLayout {
  /** Ukuran huruf judul (cqh). */
  size: number;
  /** Jumlah baris judul (1–3). */
  lines: number;
}

/** Perkiraan jumlah baris teks yang dibungkus per kata pada lebar `perLine` huruf. */
function wrapCount(text: string, perLine: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const need = used ? used + 1 + word.length : word.length;
    if (need <= perLine || !used) used = need;
    else {
      lines += 1;
      used = word.length;
    }
    while (used > perLine) {
      lines += 1;
      used -= perLine;
    }
  }
  return lines;
}

/**
 * Judul lagu di atas lirik: satu baris bila muat; bila terlalu panjang
 * dibungkus menjadi 2 baris, lalu diperkecil sedikit hingga paling banyak 3 baris.
 */
export function songTitleLayout(title: string | null | undefined, code?: string | null, side = false): SongTitleLayout {
  const text = stripInline(title ?? "").trim();
  // Teks di kiri/kanan (Tema Saya): judul hanya selebar ±56% slide.
  const width = (side ? 0.56 : 0.84) * slideWidth();
  for (const size of [5.6, 5, 4.4, 3.8]) {
    const codeWidth = code ? (code.length * 0.62 + 1.2) * size : 0;
    // 0.62: lebar rata-rata huruf tebal yang lebar (mis. Verdana); lebih aman daripada terlalu sempit.
    const perLine = Math.max(8, Math.floor((width - codeWidth - 1.6 * size) / (0.62 * size)));
    const lines = wrapCount(text, perLine);
    if (lines === 1 && size === 5.6) return { size, lines };
    if (lines <= 2 && size >= 5) return { size, lines };
    if (lines <= 3) return { size, lines };
  }
  return { size: 3.8, lines: 3 };
}

/** Tinggi tambahan (cqh) yang diambil judul lagu lebih dari satu baris. */
export function songTitleExtra(layout: SongTitleLayout | null): number {
  return layout ? (layout.lines - 1) * layout.size * 1.2 : 0;
}

/** Tinggi area isi: keterangan (ayat) dan judul lagu mengambil sebagian slide. */
export function contentHeight(caption: boolean, song: boolean | SongTitleLayout | null): number {
  const extra = typeof song === "object" ? songTitleExtra(song) : 0;
  return (caption ? 68 : 78) - (song ? 14 + extra : 0);
}

/** Ukuran maksimum teks isi sebelum diperkecil (cqh). */
export const CONTENT_MAX_SIZE = 9;

/**
 * Ukuran terbesar teks isi (cqh). Mode ukuran seragam: satu ukuran untuk semua
 * slide (teks pendek tidak diperbesar); selain itu batas atas yang diperkecil
 * bila teks panjang. `itemFactor` = ukuran khusus butir (60–160%).
 */
export function contentMaxSize(textScale: number, itemFactor: number): number {
  const uniform = uniformFontCqh();
  return uniform ? uniform * itemFactor : CONTENT_MAX_SIZE * textScale * itemFactor;
}

export interface FitOptions {
  charWidth: number;
  /** Ukuran terbesar teks isi (cqh), lihat `contentMaxSize`. */
  maxSize: number;
  availableHeight: number;
  /** Ukuran minimum (cqh); 0 = tidak pernah dipecah. */
  minSize: number;
}

const MAX_PARTS = 12;

function fits(text: string, opts: FitOptions): boolean {
  const lines = text.split("\n").map(parseLine);
  return fitSize(lines, opts.availableHeight, opts.charWidth, opts.maxSize) >= opts.minSize;
}

/** Membagi baris menjadi `n` kelompok berurutan dengan tinggi serata mungkin. */
function groupLines(raw: string[], heights: number[], headings: boolean[], n: number): string[] {
  const total = heights.reduce((a, b) => a + b, 0);
  const groups: string[] = [];
  let start = 0;
  let acc = 0;
  for (let g = 1; g < n; g++) {
    const target = (total * g) / n;
    let end = start + 1;
    acc += heights[start];
    // Tambah baris selama makin dekat ke target, sisakan cukup baris untuk kelompok berikutnya.
    while (end < raw.length - (n - g) && Math.abs(acc + heights[end] - target) < Math.abs(acc - target)) {
      acc += heights[end];
      end++;
    }
    // Judul bagian tidak dibiarkan sendirian di akhir slide.
    if (headings[end - 1] && end < raw.length - (n - g)) {
      acc += heights[end];
      end++;
    }
    groups.push(raw.slice(start, end).join("\n"));
    start = end;
  }
  groups.push(raw.slice(start).join("\n"));
  return groups;
}

/** Memecah satu baris panjang di batas kalimat/klausa; penanda P:/J: atau # ikut di tiap bagian. */
function splitLine(line: string, opts: FitOptions): string[] {
  const role = splitRole(line);
  const prefix = line.startsWith("# ") ? "# " : role ? line.slice(0, line.length - role.text.length) : "";
  const body = line.slice(prefix.length);
  const plainLength = stripInline(body).length;
  for (let n = 2; n <= MAX_PARTS; n++) {
    // Dipecah pada teks polos; format yang terpotong dibuka lagi di bagian berikutnya.
    const pieces = splitInline(body, (plain) => splitLongText(plain, Math.ceil((plainLength / n) * 1.15)));
    if (pieces.length < 2) return [line];
    const parts = pieces.map((p) => prefix + p);
    if (parts.every((p) => fits(p, opts))) return parts;
    if (n === MAX_PARTS) return parts;
  }
  return [line];
}

/**
 * Memecah teks satu slide menjadi beberapa slide bila ukuran hurufnya akan
 * di bawah batas minimum. Dicari jumlah slide terkecil yang semuanya terbaca,
 * dengan isi serata mungkin; satu baris yang terlalu panjang dipecah di batas
 * kalimat/klausa (penanda P:/J: ikut).
 */
export function splitToFit(text: string, opts: FitOptions): string[] {
  if (!opts.minSize || fits(text, opts)) return [text];
  const raw = text.split("\n");
  if (raw.length === 1) return splitLine(raw[0], opts);

  const lines = raw.map(parseLine);
  const heights = lines.map((l) => textHeight([l], opts.minSize, opts.charWidth));
  const headings = lines.map((l) => !!l.heading);
  let groups = raw;
  for (let n = 2; n <= Math.min(raw.length, MAX_PARTS); n++) {
    const candidate = groupLines(raw, heights, headings, n);
    groups = candidate;
    if (candidate.every((g) => fits(g, opts))) break;
  }
  // Kelompok yang masih terlalu panjang (satu baris sangat panjang) dipecah lagi.
  const out = groups.flatMap((g) => (fits(g, opts) ? [g] : g.includes("\n") ? splitToFit(g, opts) : splitLine(g, opts)));
  return trimSpacers(out);
}

/** Baris jarak (Shift+Enter) di batas antar-pecahan tidak berguna: dibuang, termasuk pecahan yang hanya berisi jarak. */
function trimSpacers(parts: string[]): string[] {
  const trimmed = parts.map((part, i) => {
    const lines = part.split("\n");
    let a = 0;
    let b = lines.length;
    if (i > 0) while (a < b && isSpacerLine(lines[a])) a++;
    if (i < parts.length - 1) while (b > a && isSpacerLine(lines[b - 1])) b--;
    return lines.slice(a, b).join("\n");
  });
  const kept = trimmed.filter((p) => p.split("\n").some((l) => !isSpacerLine(l)));
  return kept.length ? kept : parts;
}

/**
 * Penanda P:/J:/P+J: berlaku untuk baris-baris berikutnya sampai penanda lain
 * atau judul bagian. Bila slide pecahan diawali baris lanjutan tanpa penanda,
 * penandanya ditulis ulang agar jemaat tetap tahu gilirannya.
 */
export function carryRoles(parts: string[]): string[] {
  let role: string | null = null;
  return parts.map((part, index) => {
    const lines = part.split("\n");
    const first = parseLine(lines[0]);
    if (index > 0 && role && !first.role && !first.heading && lines[0].trim()) lines[0] = `${role}: ${lines[0]}`;
    for (const raw of lines) {
      const line = parseLine(raw);
      if (line.heading) role = null;
      else if (line.role) role = line.role;
    }
    return lines.join("\n");
  });
}

/**
 * Menerapkan ukuran huruf ke deck: slide isi yang akan tampil lebih kecil dari
 * batas minimum (atau, di mode ukuran seragam, tidak muat pada ukuran itu)
 * dipecah ke slide berikutnya. Judul lagu dan penanda P/J ikut di tiap pecahan.
 */
export function fitDeck(deck: Deck, themeId: string | null | undefined, textScale: number): Deck {
  const uniform = uniformFontCqh();
  if (!uniform && !minFontCqh()) return deck;
  const theme = themeById(themeId);
  const font = fontByName(deck.style?.font) ?? fontByName(customLook(theme.id)?.config.font) ?? fontByName(defaultSlideFont());
  const charWidth = (font?.charWidth ?? theme.charWidth) * textWidthFactor(theme);
  const itemFactor = Math.min(1.6, Math.max(0.6, deck.style?.size ?? 1));
  const maxSize = contentMaxSize(textScale, itemFactor);
  // Mode seragam: setiap slide harus muat pada ukuran itu juga, tanpa diperkecil.
  const minSize = uniform ? maxSize : minFontCqh();
  let changed = false;
  const slides: Slide[] = [];
  for (const slide of deck.slides) {
    if ((slide.layout && slide.layout !== "content") || !slide.text.trim()) {
      slides.push({ ...slide, index: slides.length });
      continue;
    }
    const split = splitToFit(slide.text, {
      charWidth,
      maxSize,
      availableHeight: contentHeight(!!slide.caption, slide.songTitle ? songTitleLayout(slide.songTitle, slide.songCode, sideText(theme.id)) : null),
      minSize,
    });
    const parts = split.length > 1 ? carryRoles(split) : split;
    if (parts.length > 1) changed = true;
    parts.forEach((text, i) => {
      const label = parts.length > 1 ? `${slide.label} · ${i + 1}/${parts.length}` : slide.label;
      slides.push({ ...slide, index: slides.length, text, label });
    });
  }
  return changed ? { ...deck, slides } : deck;
}
