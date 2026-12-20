// Mengubah slide PowerPoint menjadi butir liturgi yang bisa diubah di aplikasi.
// Slide berurutan dengan judul dan latar yang sama (mis. bait-bait satu lagu)
// digabung menjadi satu butir; baris kosong memisahkan slidenya.

import { t } from "./i18n";
import type { ServiceItemInput } from "./types";

export interface PptxSlide {
  number: number;
  title: string | null;
  lines: string[];
  notes: string | null;
  image: string | null;
  mediaId: number | null;
}

const MAX_TITLE = 80;

function clip(text: string): string {
  return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1).trimEnd()}…` : text;
}

function range(first: number, last: number): string {
  return first === last ? t("Slide {n}", { n: first }) : t("Slide {a}–{b}", { a: first, b: last });
}

export function pptxToItems(slides: PptxSlide[]): ServiceItemInput[] {
  const groups: PptxSlide[][] = [];
  for (const slide of slides) {
    const last = groups.at(-1)?.at(-1);
    const sameGroup =
      last && slide.title && last.title === slide.title && last.mediaId === slide.mediaId && slide.lines.length > 0;
    if (sameGroup) groups.at(-1)!.push(slide);
    else groups.push([slide]);
  }
  return groups.map((group) => {
    const first = group[0];
    const parts = group.map((slide, i) => {
      const heading = i === 0 && slide.title ? [`# ${slide.title}`] : [];
      return [...heading, ...slide.lines].join("\n");
    });
    return {
      kind: "text",
      title: clip(first.title ?? first.lines[0] ?? t("Slide {n}", { n: first.number })),
      subtitle: range(first.number, group[group.length - 1].number),
      body: parts.filter(Boolean).join("\n\n"),
      backgroundId: first.mediaId,
    };
  });
}

/** Nama ibadah dari nama file ("Ibadah Natal.pptx" → "Ibadah Natal"). */
export function titleFromFile(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path;
  return name.replace(/\.pptx$/i, "").trim() || "PowerPoint";
}
