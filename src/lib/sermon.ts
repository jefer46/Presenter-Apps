// Slide khusus khotbah dan puji-pujian. Butir teks memakai penanda bagian
// [Khotbah] atau [Pujian]; baris di bawahnya diurai menjadi isian slide.
//
//   [Khotbah]
//   # KHOTBAH
//   Ayat: Yeremia 31:1-14
//   Tema: Tuhan mengasihi umat-Nya
//   Pelayan Firman: Pdt. …
//
//   [Pujian]
//   # PUJI-PUJIAN
//   Sebelum Khotbah

import { splitRole } from "./roles";
import type { SlideLayout } from "./types";

/** Penanda bagian (huruf besar, tanpa spasi) → tata letak slide khusus. */
export const LAYOUT_SECTIONS: Record<string, SlideLayout> = { KHOTBAH: "sermon", PUJIAN: "praise" };

export function layoutOfSection(key: string | null | undefined): SlideLayout | null {
  return LAYOUT_SECTIONS[(key ?? "").replace(/\s+/g, "").toUpperCase()] ?? null;
}

export const SERMON_HEADING = "KHOTBAH";
export const PRAISE_HEADING = "PUJI-PUJIAN";

const REF_LABEL = /^(ayat(?:\s+alkitab)?|bacaan(?:\s+alkitab)?|nas|firman|alkitab)\s*[:：]\s*/i;
const THEME_LABEL = /^tema(?:\s+khotbah)?\s*[:：]\s*/i;
export const PREACHER_LABEL =
  /^(pelayan\s+firman|pemberita\s+firman|pembawa\s+firman|pengk?h?otbah|khadim|pelayan|oleh)\s*[:：]\s*/i;
const LOOKS_LIKE_REFERENCE = /\d+\s*[:.]\s*\d+/;

export interface SermonFields {
  heading: string;
  reference: string;
  theme: string;
  preacher: string;
}

/** Baris tanpa awalan P:/J: dan baris jarak. */
function contentLines(text: string): string[] {
  return text
    .split("\n")
    .map((raw) => raw.replace(/\u200b/g, "").trim())
    .filter(Boolean)
    .map((line) => (line.startsWith("# ") ? line : (splitRole(line)?.text ?? line).trim()))
    .filter(Boolean);
}

export function parseSermon(text: string): SermonFields {
  const out: SermonFields = { heading: "", reference: "", theme: "", preacher: "" };
  const loose: string[] = [];
  // Tema panjang yang ditulis lebih dari satu baris: baris tanpa label sesudah "Tema:" menyambung tema.
  let inTheme = false;
  for (const line of contentLines(text)) {
    if (line.startsWith("# ")) {
      inTheme = false;
      if (!out.heading) out.heading = line.slice(2).trim();
      else loose.push(line.slice(2).trim());
      continue;
    }
    let m: RegExpExecArray | null;
    const wasTheme = inTheme;
    inTheme = false;
    if ((m = REF_LABEL.exec(line))) out.reference = line.slice(m[0].length).trim();
    else if ((m = THEME_LABEL.exec(line))) {
      out.theme = line.slice(m[0].length).trim();
      inTheme = true;
    } else if ((m = PREACHER_LABEL.exec(line))) out.preacher = line.slice(m[0].length).trim();
    else if (wasTheme) {
      out.theme = [out.theme, line].filter(Boolean).join(" ");
      inTheme = true;
    } else loose.push(line);
  }
  // Baris tanpa label: referensi ayat, lalu tema, lalu pelayan firman.
  for (const line of loose) {
    if (!out.reference && LOOKS_LIKE_REFERENCE.test(line)) out.reference = line;
    else if (!out.theme) out.theme = line;
    else if (!out.preacher) out.preacher = line;
  }
  if (!out.heading) out.heading = SERMON_HEADING;
  return out;
}

export interface PraiseFields {
  heading: string;
  subtitle: string;
}

export function parsePraise(text: string): PraiseFields {
  const lines = contentLines(text);
  const first = lines.findIndex((l) => l.startsWith("# "));
  const heading = first >= 0 ? lines[first].slice(2).trim() : PRAISE_HEADING;
  const subtitle = lines.filter((_, i) => i !== first).map((l) => l.replace(/^#\s+/, "")).join(" ");
  return { heading: heading || PRAISE_HEADING, subtitle };
}

export function sermonBody(fields: Partial<SermonFields>): string {
  return [
    "[Khotbah]",
    `# ${fields.heading || SERMON_HEADING}`,
    `Ayat: ${fields.reference ?? ""}`.trimEnd(),
    `Tema: ${fields.theme ?? ""}`.trimEnd(),
    `Pelayan Firman: ${fields.preacher ?? ""}`.trimEnd(),
  ].join("\n");
}

export function praiseBody(subtitle: string, heading = PRAISE_HEADING): string {
  return ["[Pujian]", `# ${heading}`, subtitle].filter((l, i) => i < 2 || l.trim()).join("\n");
}

/** "sebelum khotbah" / "sesudah khotbah" dari judul atau keterangan bagian. */
export function praiseMoment(text: string): string | null {
  if (/sebelum\s+(khotbah|kotbah|firman)/i.test(text)) return "Sebelum Khotbah";
  if (/(sesudah|setelah)\s+(khotbah|kotbah|firman)/i.test(text)) return "Sesudah Khotbah";
  return null;
}
