// "Deck" = kumpulan slide yang siap ditampilkan, dari sumber apa pun
// (lagu, perikop Alkitab, nanti juga butir susunan ibadah).

import { buildSlides, type Slide } from "./lyrics";
import { formatReference, type Reference } from "./reference";
import { splitLongText } from "./text";
import type { SlideStyle, Song, VerseRow } from "./types";

/** Slide lagu yang lebih panjang dari batas ini dipecah agar huruf tetap besar. */
let lyricLines = 4;

/** Batas baris lirik per slide (dari pengaturan, 2–8). */
export function getLyricLines(): number {
  return lyricLines;
}

export function setLyricLines(lines: number): void {
  lyricLines = Math.min(8, Math.max(2, Math.round(lines) || 4));
}

let songTitles = true;

/** Tampilkan judul lagu di slide lirik (pengaturan). */
export function setSongTitles(on: boolean): void {
  songTitles = on;
}

const SONG_WORD = /^\s*(menyanyikan|menyanyi|nyanyian|nyanyi|lagu|kidung)\b[\s:.,-]*/i;
const SONG_CODE = /^(KJ|NKB|NNBT|PKJ|KPJ|PPK|GB|MZM|Mazmur|NJ|KK|DSL|KPRI|LS)\.?\s*(No\.?\s*)?(\d+[a-z]?)/i;

/** "Menyanyi: Tak Kita Menyerahkan" → "Tak Kita Menyerahkan". */
export function songDisplayTitle(title: string): string {
  let t = title.trim();
  for (let k = 0; k < 2 && SONG_WORD.test(t); k++) t = t.replace(SONG_WORD, "");
  return t.trim() || title.trim();
}

/** Nomor lagu dari keterangan, mis. "KJ 450:1-5 · Penutup" → "KJ 450". */
export function songCodeOf(text: string | null | undefined): string | undefined {
  const m = text ? SONG_CODE.exec(text.trim()) : null;
  return m ? `${m[1].toUpperCase()} ${m[3]}` : undefined;
}

/** Menempelkan judul lagu ke setiap slide lirik (bukan sampul/penutup). */
export function withSongTitle(slides: Slide[], title: string, code?: string): Slide[] {
  if (!songTitles) return slides;
  const songTitle = songDisplayTitle(title);
  if (!songTitle) return slides;
  return slides.map((s) => (s.layout && s.layout !== "content" ? s : { ...s, songTitle, songCode: code }));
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
  /** Huruf/ukuran/warna khusus deck ini (butir ibadah, sampul, penutup). */
  style?: SlideStyle | null;
}

/** Latar dan gaya teks yang benar-benar dipakai satu slide (latar khusus slide > latar deck). */
export function slideLook(
  deck: Pick<Deck, "background" | "style">,
  slide: Pick<Slide, "look"> | null | undefined,
): { background: import("./types").LiveMedia | null; style: SlideStyle | null } {
  const look = slide?.look;
  if (!look) {
    // Warna polos butir menggantikan foto/video yang diwarisi dari ibadah.
    return { background: deck.style?.background ? null : deck.background ?? null, style: deck.style ?? null };
  }
  const style: SlideStyle = { ...(deck.style ?? {}), background: look.color };
  return { background: look.color ? null : look.background, style };
}

export function songDeck(song: Song): Deck {
  const code = [song.book, song.number].filter(Boolean).join(" ");
  return {
    key: `song:${song.id}`,
    title: song.title,
    subtitle: code || undefined,
    slides: withSongTitle(buildSlides(song.lyrics, song.sequence, lyricLines), song.title, code || undefined),
  };
}

/** Satu ayat per slide; ayat panjang dipecah menjadi beberapa slide. */
/**
 * Bacaan Alkitab dalam ibadah: slide pertama berisi judul ("Pembacaan Alkitab")
 * dengan referensinya di bawah, baru setelah itu slide ayat.
 */
export function withReadingTitle(deck: Deck, heading: string): Deck {
  if (deck.slides.length === 0) return deck;
  // Teks tetap "# judul" + referensi agar terbaca di layar panggung, remote, dan file .rwp;
  // tata letak "reading" menampilkannya sebagai slide judul yang khusus.
  const title: Slide = {
    index: 0,
    sectionKey: "",
    label: heading,
    text: `# ${heading}\n${deck.title}`,
    caption: deck.subtitle,
    layout: "reading",
  };
  return { ...deck, slides: [title, ...deck.slides.map((s, i) => ({ ...s, index: i + 1 }))] };
}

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
        // Nama terjemahan (mis. "TB") tidak ditampilkan di mana pun.
        caption: `${bookName} ${v.chapter}:${v.verse}`,
      });
    });
  }
  const title = formatReference(ref, bookName);
  return {
    key: `bible:${bibleName}:${title}`,
    title,
    slides,
  };
}
