// Bentuk data yang sama dengan struct Rust (serde camelCase).

export interface SongSummary {
  id: number;
  title: string;
  book: string | null;
  number: string | null;
}

export interface Song extends SongSummary {
  author: string | null;
  lyrics: string;
  sequence: string | null;
  updatedAt: string;
}

export interface SongInput {
  id?: number;
  title: string;
  book?: string | null;
  number?: string | null;
  author?: string | null;
  lyrics: string;
  sequence?: string | null;
}

export type LiveMode = "normal" | "black" | "clear";

export interface LiveSlide {
  text: string;
  label: string;
  title: string;
  /** Keterangan kecil di bawah slide, mis. "Yohanes 3:16 (TB)". */
  caption?: string | null;
}

export interface BibleInfo {
  id: number;
  name: string;
  language: string | null;
  source: string | null;
  verseCount: number;
}

export interface BookInfo {
  book: number;
  name: string;
  chapters: number;
}

export interface VerseRow {
  book: number;
  chapter: number;
  verse: number;
  text: string;
}

export interface PassageQuery {
  bibleId: number;
  book: number;
  startChapter: number;
  startVerse: number;
  endChapter: number;
  endVerse: number;
}

export interface LiveState {
  mode: LiveMode;
  slide: LiveSlide | null;
}
