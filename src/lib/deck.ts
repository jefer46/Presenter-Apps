// "Deck" = kumpulan slide yang siap ditampilkan, dari sumber apa pun
// (lagu, perikop Alkitab, nanti juga butir susunan ibadah).

import { buildSlides, type Slide } from "./lyrics";
import { formatReference, type Reference } from "./reference";
import { splitLongText } from "./text";
import type { Song, VerseRow } from "./types";

/** Slide lagu yang lebih panjang dari batas ini dipecah agar huruf tetap besar. */
let lyricLines = 4;

/** Batas baris lirik per slide (dari pengaturan, 2–8). */
export function getLyricLines(): number {
  return lyricLines;
}

export function setLyricLines(lines: number): void {
  lyricLines = Math.min(8, Math.max(2, Math.round(lines) || 4));
}

export interface DeckBackground {
  /** Latar foto/video deck; tanpa nilai = latar tema. */
  background?: import("./types").LiveMedia | null;
}

export interface Deck extends DeckBackground {
  /** Kunci unik sumber, mis. "song:12" atau "bible:1:43:3:16-3:18". */
  key: string;
  title: string;
  subtitle?: string;
  slides: Slide[];
}

export function songDeck(song: Song): Deck {
  const code = [song.book, song.number].filter(Boolean).join(" ");
  return {
    key: `song:${song.id}`,
    title: song.title,
    subtitle: code || undefined,
    slides: buildSlides(song.lyrics, song.sequence, lyricLines),
  };
}

/** Satu ayat per slide; ayat panjang dipecah menjadi beberapa slide. */
export function bibleDeck(
  verses: VerseRow[],
  ref: Reference,
  bookName: string,
  bibleName: string,
): Deck {
  const slides: Slide[] = [];
  for (const v of verses) {
    const parts = splitLongText(v.text);
    parts.forEach((text, i) => {
      const part = parts.length > 1 ? ` (${i + 1}/${parts.length})` : "";
      slides.push({
        index: slides.length,
        sectionKey: `${v.chapter}:${v.verse}`,
        label: `${v.chapter}:${v.verse}${part}`,
        text,
        caption: `${bookName} ${v.chapter}:${v.verse} (${bibleName})`,
      });
    });
  }
  const title = formatReference(ref, bookName);
  return {
    key: `bible:${bibleName}:${title}`,
    title,
    subtitle: bibleName,
    slides,
  };
}
