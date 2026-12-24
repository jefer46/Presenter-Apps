// Membaca teks buku lagu (mis. PDF NNBT) menjadi lagu: nomor, judul, dan
// lirik saja. Pencipta, aransemen, nada dasar, referensi ayat, dan nomor
// halaman dibuang.

import { buildLyrics, titleCase } from "./liturgy";

export interface BookSong {
  book: string;
  number: string;
  title: string;
  lyrics: string;
  sequence: string | null;
}

const BOOKS = "NNBT|KJ|NKB|PKJ|KPRI|GB|PPK|NJ|KK|DSL";
/** "NNBT 1 PUJILAH DIA", "KJ No. 10 - Judul", "NKB 207. Judul". */
const HEADER = new RegExp(`^(${BOOKS})\\.?\\s*(?:No\\.?\\s*)?(\\d{1,4}[a-z]?)\\s*[.:\\-–]?\\s+(\\S.*)$`, "i");
const VERSE_NUMBER = /^(\d{1,2})\s*[.)]?$/;
/** Nomor bait di awal baris lirik: "Bait 2. Teks…", "2. Teks…", "Ayat 3: Teks…". */
const VERSE_INLINE = /^(?:(?:bait|ayat|verse)\s*)?(\d{1,2})\s*[.:)]\s+(\S.*)$/i;
/** Awal daftar rujukan ayat di akhir lagu (KJ): sisanya bukan lirik. */
const REFERENCES = /^(referensi|rujukan|dasar|nas)\s+(ayat|alkitab)\b/i;
/** Baris sumber/situs, mis. "Dikutip dari contoh.co". */
const SOURCE = /\b[\w-]+\.(org|com|net|id|co)\b|https?:|www\./i;
/** Rujukan ayat saja, mis. "Mzm 89:7; Yes 40:25". */
const ONLY_REFERENCES = /^(?:[1-3]?\s*[A-Za-z.]+\s+\d+\s*:\s*[\d\-–,\s]+[;,]?\s*)+$/;
const VERSION = /^versi\s*(\d+)\s*$/i;
const REFRAIN_ONLY = /^(refrein|reff?|refrain|chorus)\s*[:.]?\s*$/i;
const REFRAIN_INLINE = /^(refrein|reff?|refrain|chorus)\s*[:.]\s*\S/i;
/** Baris keterangan: tahun, nada dasar, birama, nama pencipta, ayat. */
const META = [
  /\b(1[5-9]|20)\d{2}\b/, // tahun, mis. "Nono O.F. Korengkeng 2002"
  /^\d\s*=\s*[A-G]/i, // nada dasar "1=G 4/4"
  /^(do|nada)\s*=\s*[A-G]/i,
  /^\d\/\d$/, // birama
  /^(syair|lagu|teks|musik|melodi|terj(emahan)?|arr(ansemen)?|aransemen|cipt(aan)?|pencipta|penulis|ref(erensi)?|ayat|bdk|dari)\b\s*[:.]?/i,
  /\b\d+\s*:\s*\d+/, // referensi ayat "Mzm 150:1-6"
];

function isMeta(line: string): boolean {
  return META.some((re) => re.test(line));
}

function cleanLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Judul huruf besar semua → huruf kapital di awal kata. */
function songTitle(raw: string): string {
  const t = cleanLine(raw).replace(/[.\-–\s]+$/, "");
  const letters = t.replace(/[^A-Za-z]/g, "");
  const upper = letters.replace(/[^A-Z]/g, "").length;
  // Judul yang hampir semuanya kapital (mis. "ALLAH BESAR KUASA-Mu").
  if (letters.length > 0 && upper / letters.length >= 0.8) {
    return titleCase(t.toUpperCase()).replace(/-(mu|nya|ku)\b/gi, (_, p: string) => `-${p[0].toUpperCase()}${p.slice(1).toLowerCase()}`);
  }
  return t;
}

/**
 * Memecah baris-baris teks buku lagu menjadi daftar lagu. Hanya versi
 * pertama yang diambil bila satu lagu punya beberapa versi.
 */
export function parseSongbook(lines: string[]): BookSong[] {
  const songs: BookSong[] = [];
  let current: { book: string; number: string; title: string; lines: { text: string; numbered: boolean }[] } | null = null;
  let phase: "meta" | "lyrics" | "skip" = "meta";
  let verse = 0;
  let numberedNext = false;
  /** Belum ada penanda "Versi 1"/bait 1: baris yang terkumpul bisa saja keterangan. */
  let provisional = true;

  const finish = () => {
    if (current && current.lines.length > 0) {
      const { lyrics, sequence } = buildLyrics(current.lines);
      if (lyrics.trim()) songs.push({ book: current.book, number: current.number, title: current.title, lyrics, sequence });
    }
    current = null;
  };

  for (const raw of lines) {
    const line = cleanLine(raw);
    if (!line) continue;

    const header = HEADER.exec(line);
    if (header && /[A-Za-z]{2}/.test(header[3])) {
      finish();
      current = { book: header[1].toUpperCase(), number: header[2].toLowerCase(), title: songTitle(header[3]), lines: [] };
      phase = "meta";
      verse = 0;
      numberedNext = false;
      provisional = true;
      continue;
    }
    if (!current || phase === "skip") continue;

    const version = VERSION.exec(line);
    if (version) {
      // "Versi 1" mengakhiri keterangan; versi berikutnya dilewati.
      if (Number(version[1]) > 1 && !provisional && current.lines.length > 0) {
        phase = "skip";
      } else {
        // Baris sebelum "Versi 1" adalah keterangan (mis. nama pencipta tanpa tahun).
        if (provisional) current.lines = [];
        provisional = false;
        phase = "lyrics";
      }
      continue;
    }

    if (REFERENCES.test(line)) {
      phase = "skip";
      continue;
    }
    if (SOURCE.test(line)) continue;

    const inline = VERSE_INLINE.exec(line);
    if (inline && Number(inline[1]) === verse + 1 && !ONLY_REFERENCES.test(inline[2])) {
      if (verse === 0 && provisional) current.lines = [];
      provisional = false;
      verse += 1;
      phase = "lyrics";
      const rest = inline[2];
      const refrain = REFRAIN_ONLY.test(rest) || REFRAIN_INLINE.test(rest);
      current.lines.push({ text: REFRAIN_ONLY.test(rest) ? "Reff:" : rest, numbered: !refrain });
      numberedNext = false;
      continue;
    }

    const num = VERSE_NUMBER.exec(line);
    if (num) {
      // Nomor bait harus urut; angka lain (nomor halaman) dibuang.
      if (Number(num[1]) === verse + 1) {
        if (verse === 0 && provisional) current.lines = [];
        provisional = false;
        verse += 1;
        numberedNext = true;
        phase = "lyrics";
      }
      continue;
    }

    if (phase === "meta") {
      if (isMeta(line)) continue;
      phase = "lyrics";
    } else if (/^\d\s*=\s*[A-G]/i.test(line)) {
      continue;
    }

    const text = REFRAIN_ONLY.test(line) ? "Reff:" : line;
    const refrain = REFRAIN_ONLY.test(line) || REFRAIN_INLINE.test(line);
    current.lines.push({ text, numbered: numberedNext && !refrain });
    numberedNext = false;
  }
  finish();
  return songs;
}
