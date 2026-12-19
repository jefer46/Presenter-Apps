// Parser referensi Alkitab yang diketik operator, mis.
//   "yoh 3:16"  "Yoh. 3:16-18"  "1kor 13"  "mzm 23:1-6"  "kej 1:26-2:3"  "mat 5-7"

import { resolveBook } from "./bibleBooks";

export interface Reference {
  book: number;
  startChapter: number;
  /** null = mulai dari awal pasal. */
  startVerse: number | null;
  endChapter: number;
  /** null = sampai akhir pasal. */
  endVerse: number | null;
}

export type ParsedInput =
  | { kind: "reference"; reference: Reference }
  | { kind: "book"; book: number }
  | { kind: "none" };

// [kitab] [pasal] (: ayat) (- (pasal:)ayat | - pasal)
const PATTERN =
  /^\s*((?:[1-3]\s*)?[^\d\s][^\d]*?)\s*(?:(\d+)(?:\s*[:.,]\s*(\d+))?(?:\s*[-–—]\s*(\d+)(?:\s*[:.,]\s*(\d+))?)?)?\s*$/;

export function parseReferenceInput(input: string, extra?: ReadonlyMap<string, number>): ParsedInput {
  const match = PATTERN.exec(input);
  if (!match) return { kind: "none" };
  const [, bookText, c1, v1, n2, v2] = match;
  const book = resolveBook(bookText, extra);
  if (!book) return { kind: "none" };
  if (!c1) return { kind: "book", book };

  const startChapter = Number(c1);
  const startVerse = v1 ? Number(v1) : null;
  let endChapter = startChapter;
  let endVerse = startVerse;

  if (n2 && v2) {
    // kej 1:26-2:3
    endChapter = Number(n2);
    endVerse = Number(v2);
  } else if (n2) {
    if (startVerse !== null) endVerse = Number(n2); // yoh 3:16-18
    else endChapter = Number(n2); // mat 5-7
  }

  if (startChapter < 1 || endChapter < startChapter) return { kind: "none" };
  if (endChapter === startChapter && startVerse !== null && endVerse !== null && endVerse < startVerse) {
    return { kind: "none" };
  }
  return { kind: "reference", reference: { book, startChapter, startVerse, endChapter, endVerse } };
}

/** "Yohanes 3:16–18", "Yohanes 3", "Matius 5–7", "Kejadian 1:26–2:3". */
export function formatReference(ref: Reference, bookName: string): string {
  const start = ref.startVerse === null ? `${ref.startChapter}` : `${ref.startChapter}:${ref.startVerse}`;
  let end = "";
  if (ref.endChapter !== ref.startChapter) {
    end = ref.endVerse === null ? `${ref.endChapter}` : `${ref.endChapter}:${ref.endVerse}`;
  } else if (ref.endVerse !== null && ref.endVerse !== ref.startVerse) {
    end = `${ref.endVerse}`;
  }
  return `${bookName} ${start}${end ? `–${end}` : ""}`;
}
