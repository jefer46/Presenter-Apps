// Tampilan pilihan sebuah slide: template, desain judul lagu, dan warna
// penanda P, J, P+J. Urutan yang berlaku: slide ini (lapisan) > butir/sampul
// (gaya) > bawaan aplikasi (Pengaturan).

import { slideWidth, fontByName } from "./display";
import type { RoleKind } from "./roles";
import { splitRole } from "./roles";
import { stripInline } from "./richText";
import { parsePraise, parseSermon } from "./sermon";
import { SLIDE_TEMPLATES, templateById, type FieldKey, type SlideTemplate, type TemplateField, type TemplateGroup } from "./slideTemplates";
import { parseCoverText } from "./themes";
import type { DesignRef, SlideDesign, SlideElement, SlideLayer, SlideLayout, SlideStyle } from "./types";

const HEX = /^#[0-9a-f]{6}$/i;

/** Warna terang (luminans tinggi) memakai teks gelap. */
export function isLightColor(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

function cleanColors(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && HEX.test(v)) out[k] = v.toLowerCase();
  return out;
}

/** Membuang isian kosong; null bila tidak ada pilihan sama sekali. */
export function cleanDesign(design: SlideDesign | null | undefined): SlideDesign | null {
  if (!design) return null;
  const out: SlideDesign = {};
  if (design.template) out.template = design.template;
  if (design.song) out.song = design.song;
  if (design.roles && Object.keys(design.roles).length) out.roles = design.roles;
  return Object.keys(out).length ? out : null;
}

export function parseDesign(raw: string | undefined): SlideDesign | null {
  try {
    const v = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (!v || typeof v !== "object") return null;
    const ref = (x: unknown): DesignRef | null => {
      const o = x as { id?: unknown; colors?: unknown } | null;
      return o && typeof o === "object" && typeof o.id === "string" ? { id: o.id, colors: cleanColors(o.colors) } : null;
    };
    return cleanDesign({ template: ref(v.template), song: ref(v.song), roles: cleanColors(v.roles) });
  } catch {
    return null;
  }
}

/** Warna bawaan aplikasi (Pengaturan), diisi `applyDisplay`. */
let defaults: SlideDesign | null = null;
export function setDefaultDesign(design: SlideDesign | null): void {
  defaults = design;
}

export function resolveDesign(style: SlideStyle | null | undefined, layer: SlideLayer | null | undefined): SlideDesign {
  const a = layer?.design;
  const b = style?.design;
  return {
    template: a?.template ?? b?.template ?? null,
    song: a?.song ?? b?.song ?? defaults?.song ?? null,
    roles: { ...defaults?.roles, ...b?.roles, ...a?.roles },
  };
}

// ---------- Warna P, J, P+J ----------

export const ROLES: { kind: RoleKind; sign: string; label: string; box: string; text: string }[] = [
  { kind: "leader", sign: "P", label: "Pemimpin", box: "#2563eb", text: "#ffffff" },
  { kind: "people", sign: "J", label: "Jemaat", box: "#f59e0b", text: "#1c1204" },
  { kind: "together", sign: "P+J", label: "Bersama", box: "#16a34a", text: "#ffffff" },
];

/** Warna huruf tanda: pilihan sendiri, atau hitam/putih yang terbaca di atas kotaknya. */
export function roleTextColor(kind: RoleKind, roles: Record<string, string> | undefined): string {
  const info = ROLES.find((r) => r.kind === kind)!;
  const box = roles?.[kind];
  return roles?.[`${kind}Text`] ?? (box ? (isLightColor(box) ? "#111318" : "#ffffff") : info.text);
}

export function roleVars(roles: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { kind } of ROLES) {
    if (!roles?.[kind] && !roles?.[`${kind}Text`]) continue;
    if (roles[kind]) out[`--role-${kind}-bg`] = roles[kind];
    out[`--role-${kind}-fg`] = roleTextColor(kind, roles);
  }
  return out;
}

// ---------- Desain judul lagu ----------

export type SongSlot = "bar" | "text" | "codeBg" | "codeText" | "accent";

export const SONG_SLOT_LABEL: Record<SongSlot, string> = {
  bar: "Latar judul",
  text: "Huruf judul",
  codeBg: "Kotak nomor",
  codeText: "Huruf nomor",
  accent: "Hiasan",
};

export interface SongDesign {
  id: string;
  name: string;
  colors: Partial<Record<SongSlot, string>>;
}

export const SONG_DESIGNS: SongDesign[] = [
  { id: "pita", name: "Pita", colors: { bar: "#c62f3b", text: "#ffffff", codeBg: "#7d1723", codeText: "#ffe3b0" } },
  { id: "kapsul", name: "Kapsul", colors: { bar: "#ffffff", text: "#14213d", codeBg: "#2f6fed", codeText: "#ffffff" } },
  { id: "garis", name: "Garis Emas", colors: { text: "#ffe2a0", codeText: "#ffffff", accent: "#e0a93b" } },
  { id: "miring", name: "Miring", colors: { bar: "#12b5a6", text: "#06221f", codeBg: "#0b1f2a", codeText: "#7ff0e3", accent: "#ffd166" } },
  { id: "kartu", name: "Kartu", colors: { bar: "#171a2b", text: "#ffffff", codeBg: "#171a2b", codeText: "#ffb54a", accent: "#ffb54a" } },
];

export function songDesignById(id: string | null | undefined): SongDesign | null {
  return id ? SONG_DESIGNS.find((d) => d.id === id) ?? null : null;
}

// ---------- Template buatan pengguna ----------

/** Template hasil ubah warna yang disimpan (`kind` "slide" atau "song"). */
export interface SavedDesign {
  kind: "slide" | "song";
  name: string;
  id: string;
  colors: Record<string, string>;
}

export const MAX_SAVED_DESIGNS = 200;

export function parseSavedDesigns(raw: string | undefined): SavedDesign[] {
  try {
    const list = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((d): d is SavedDesign => !!d && typeof d.name === "string" && !!d.name.trim() && (d.kind === "song" ? !!songDesignById(d.id) : !!templateById(d.id)))
      .map((d): SavedDesign => ({ kind: d.kind === "song" ? "song" : "slide", name: d.name.trim().slice(0, 60), id: d.id, colors: cleanColors(d.colors) }))
      .slice(0, MAX_SAVED_DESIGNS);
  } catch {
    return [];
  }
}

const sameSaved = (a: SavedDesign, kind: SavedDesign["kind"], name: string) =>
  a.kind === kind && a.name.toLowerCase() === name.trim().toLowerCase();

/** Menyimpan template; nama yang sama (jenis yang sama) diperbarui. */
export function upsertSaved(list: SavedDesign[], item: SavedDesign): SavedDesign[] {
  const clean = { ...item, name: item.name.trim().slice(0, 60) };
  const at = list.findIndex((d) => sameSaved(d, clean.kind, clean.name));
  return at < 0 ? [...list, clean] : list.map((d, i) => (i === at ? clean : d));
}

export function removeSaved(list: SavedDesign[], item: SavedDesign): SavedDesign[] {
  return list.filter((d) => !sameSaved(d, item.kind, item.name));
}

// ---------- Menata teks ke dalam template ----------

export interface ResolvedTemplate {
  def: SlideTemplate;
  /** Warna bawaan ditimpa pilihan pengguna. */
  colors: Record<string, string>;
  /** true = teks panjang: isi slide utuh di atas latar template yang polos. */
  plain: boolean;
}

/**
 * Teks yang muat dalam isian template (judul, ayat, tema, …) ditata di
 * kotaknya. Lirik, ayat, dan liturgi tetap tampil utuh di atas latar polos
 * berwarna sama, jadi tidak ada teks yang hilang.
 */
export function usesPlainLayout(text: string, layout: SlideLayout | null | undefined, song: boolean, caption: boolean): boolean {
  if (layout && layout !== "content") return false;
  if (song || caption) return true;
  const lines = text.split("\n").filter((l) => l.trim());
  return lines.length > 4 || lines.some((l) => splitRole(l)) || lines.some((l) => l.length > 120) || lines.filter((l) => l.startsWith("# ")).length > 1;
}

export function resolveTemplate(
  ref: DesignRef | null | undefined,
  slide: { text: string; layout?: SlideLayout | null; songTitle?: string | null; caption?: string | null },
): ResolvedTemplate | null {
  const def = templateById(ref?.id);
  if (!def) return null;
  return {
    def,
    colors: { ...(def.colors as Record<string, string>), ...ref?.colors },
    plain: usesPlainLayout(slide.text, slide.layout, !!slide.songTitle, !!slide.caption),
  };
}

type Fields = Partial<Record<FieldKey, string>>;

/** Mengurai teks slide menjadi isian sesuai kelompok template. */
export function templateFields(group: TemplateGroup, text: string, caption: string | null | undefined, layout?: SlideLayout | null): Fields {
  const extra = caption?.trim() || undefined;
  if (group === "sermon") return { ...parseSermon(text) };
  if (group === "praise") return layout === "cover" || layout === "closing" ? coverAsPraise(text) : { ...parsePraise(text) };
  if (group === "reading") {
    const [first = "", ...rest] = text.split("\n").map((l) => l.trim()).filter(Boolean);
    return { heading: first.replace(/^#+\s*/, ""), reference: rest.map((l) => l.replace(/^#+\s*/, "")).join(" "), version: extra };
  }
  const cover = parseCoverText(text);
  return { kicker: cover.kicker.join("\n"), title: cover.title, subtitle: cover.subtitle.map((l) => l.replace(/^#+\s*/, "")).join("\n"), caption: extra };
}

function coverAsPraise(text: string): Fields {
  const cover = parseCoverText(text);
  return { heading: cover.title, subtitle: [...cover.kicker, ...cover.subtitle].join(" ") };
}

/** Jumlah baris bila `text` dibungkus per kata pada lebar tertentu (dalam huruf). */
function wrappedRows(text: string, perRow: number): number {
  let rows = 0;
  for (const raw of text.split("\n")) {
    let used = 0;
    rows += 1;
    for (const word of raw.split(/\s+/).filter(Boolean)) {
      // Kata yang lebih panjang dari satu baris tidak boleh terpotong.
      if (word.length > perRow) return Infinity;
      if (used && used + 1 + word.length > perRow) {
        rows += 1;
        used = word.length;
      } else used += (used ? 1 : 0) + word.length;
    }
  }
  return rows;
}

export interface PlacedText extends TemplateField {
  key: string;
  text: string;
  family?: string;
  fontName: string;
  color: string;
}

/** Teks slide di kotak-kotak template, dengan ukuran huruf yang muat (persen tinggi slide). */
export function placeTemplate(
  tpl: ResolvedTemplate,
  slide: { text: string; caption?: string | null; layout?: SlideLayout | null },
  opts: { scale: number; font?: string | null },
): PlacedText[] {
  const fields = templateFields(tpl.def.group, slide.text, slide.caption, slide.layout);
  return tpl.def.fields.flatMap((f, i) => {
    const source = fields[f.f]?.trim();
    if (!source) return [];
    const text = f.lit ?? source;
    const fontName = opts.font ?? f.font ?? tpl.def.font;
    const font = fontByName(fontName);
    const bold = (f.weight ?? 500) >= 700 ? 1.06 : 1;
    const plain = stripInline(text);
    // Huruf besar lebih lebar daripada huruf kecil.
    const letters = plain.replace(/[^\p{L}]/gu, "");
    const caps = f.upper ? 1 : letters.replace(/[^\p{Lu}]/gu, "").length / Math.max(letters.length, 1);
    const charWidth = (font?.charWidth ?? 0.56) * bold * (1 + 0.24 * caps) + (f.ls ?? 0);
    const width = (f.w / 100) * slideWidth();
    const lh = f.lh ?? 1.2;
    let size = f.size * opts.scale;
    while (size > 1.5 && wrappedRows(plain, width / (charWidth * size)) * size * lh > f.h + 0.01) size -= 0.1;
    return [{ ...f, key: `${f.f}-${i}`, text, size: Math.round(size * 100) / 100, family: font?.family, fontName, color: tpl.colors[f.s] }];
  });
}

/** Kotak teks bebas dari teks template, untuk diedit satu per satu di editor bebas. */
export function templateElements(placed: PlacedText[], newId: () => string): SlideElement[] {
  return placed.map((f) => ({
    id: newId(),
    kind: "text",
    // Kotak teks bebas punya jarak tepi 0,3 em: digeser agar hurufnya tetap di tempat semula (slide 16:9).
    x: f.x - 0.3 * f.size * (9 / 16),
    y: f.y,
    w: f.w + 0.6 * f.size * (9 / 16),
    h: f.h,
    text: f.upper && stripInline(f.text) === f.text ? f.text.toUpperCase() : f.text,
    size: f.size,
    font: f.fontName,
    color: f.color,
    bold: (f.weight ?? 500) >= 700,
    italic: !!f.italic,
    align: f.align ?? "left",
    valign: f.valign ?? "middle",
  }));
}

/** Contoh teks tiap kelompok untuk galeri template. */
export const TEMPLATE_SAMPLES: Record<TemplateGroup, { text: string; caption?: string; layout: SlideLayout }> = {
  sermon: { layout: "sermon", text: "# KHOTBAH\nAyat: Yeremia 31:1-14\nTema: Tuhan Mengasihi Umat-Nya\nPelayan Firman: Pdt. Maria Tan" },
  praise: { layout: "praise", text: "# PUJI-PUJIAN\nSebelum Khotbah" },
  closing: { layout: "closing", text: "Terima kasih\n# Tuhan Memberkati\nSampai jumpa di ibadah berikutnya" },
  cover: { layout: "cover", text: "Selamat Datang\n# Ibadah Minggu\nBersyukur dalam segala hal", caption: "Minggu, 3 Januari 2027" },
  reading: { layout: "reading", text: "# Pembacaan Alkitab\nMazmur 23:1-6", caption: "TB" },
};

/** Kelompok template yang cocok untuk tata letak slide (tab awal di galeri). */
export function groupForLayout(layout: SlideLayout | null | undefined): TemplateGroup | "all" {
  return layout === "sermon" || layout === "praise" || layout === "closing" || layout === "cover" || layout === "reading" ? layout : "all";
}

export { SLIDE_TEMPLATES };
