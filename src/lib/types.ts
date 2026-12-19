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
}

export interface LiveState {
  mode: LiveMode;
  slide: LiveSlide | null;
}
