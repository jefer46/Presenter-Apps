// Mengenali struktur tata ibadah dari paragraf dokumen Word, lalu
// menyusunnya menjadi butir ibadah (teks liturgi, lagu, bacaan Alkitab).
//
// Pola yang dikenali (umum di tata ibadah gereja di Indonesia):
// - Kepala dokumen rata tengah di awal: judul ibadah dan tanggal.
// - Judul bagian: paragraf tebal, umumnya HURUF BESAR, boleh diberi
//   keterangan dalam kurung, mis. "TAHBISAN (Jemaat berdiri)".
// - Liturgi berbalas: "P<tab>…", "J<tab>…", "P+J<tab>…".
// - Lagu: "Menyanyi KJ. No. 54. JUDUL" atau "Menyanyi KJ. 412 - Judul",
//   diikuti lirik. "Refrein:" membuka reff, paragraf bernomor membuka bait,
//   dan kata "Refrein" di akhir baris berarti reff diulang.
// - Bacaan: "Marilah kita membaca Alkitab : YEREMIA 31 : 1 - 14" menjadi
//   butir Alkitab yang diambil dari Alkitab yang diimpor.

import { resolveBookExact, bookDisplayName } from "./bibleBooks";
import { splitLongText } from "./text";
import { splitRole } from "./roles";
import { PREACHER_LABEL, praiseBody, praiseMoment, sermonBody } from "./sermon";

export interface DocParagraph {
  text: string;
  bold: "all" | "some" | "none";
  italic: "all" | "some" | "none";
  numbered: boolean;
  align: string | null;
  style: string | null;
}

export type DraftKind = "song" | "text" | "bible";

export interface ServiceItemDraft {
  kind: DraftKind;
  title: string;
  subtitle: string | null;
  body: string;
  sequence: string | null;
  /** Untuk mencocokkan dengan pustaka lagu (lagu saja). */
  songBook?: string;
  songNumber?: string;
}

export interface ServiceDraft {
  title: string;
  date: string | null;
  items: ServiceItemDraft[];
}

const SPEAKER = /^(P\s*\+\s*J|Pemimpin|Jemaat|Semua|PL|Pnt|P|J)\s*(?:\t|:)\s*(.*)$/i;
const PEOPLE_ROLE = /^(J|Jemaat|Semua|P\+J)$/i;
const SONG_PREFIX = /^(menyanyi(?:kan)?|nyanyian|lagu|pujian)\b\s*[:\-–]?\s*(.*)$/i;
const SONG_CODE = /^([A-Za-z]{2,6})\.?\s*(?:No\.?\s*)?(\d+[a-zA-Z]?)(?:\s*:\s*(\d[\d,\s\-–]*))?\s*[.,\-–:]?\s*(.*)$/;
const REFRAIN_START = /^(refrein|reff?|refrain|chorus)\s*[:.]\s*/i;
const REFRAIN_END = /[\s,.;]+(refrein|reff?)\.?$/i;
/** Nomor bait yang diketik sendiri di awal baris: "2. Teks…", "Bait 2. Teks…", "2) Teks…". */
const TYPED_VERSE = /^(?:(?:bait|ayat|verse)\s*)?(\d{1,2})\s*[.:)]\s+(\S.*)$/i;
const QUOTED = /^["“”'‘’](.+?)["“”'‘’]$/;
const MONTHS = [
  "januari", "februari", "maret", "april", "mei", "juni",
  "juli", "agustus", "september", "oktober", "november", "desember",
];
const DATE = new RegExp(`(\\d{1,2})\\s+(${MONTHS.join("|")})\\s+(\\d{4})`, "i");
const SMALL_WORDS = new Set(["dan", "di", "ke", "dari", "yang", "untuk", "atau", "dengan", "pada", "dalam"]);
const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;

/** Teks mentah tanpa spasi di depan; tab dipertahankan untuk mengenali "P<tab>…". */
function raw(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/^ +/, "");
}

function speakerOf(text: string): RegExpExecArray | null {
  return SPEAKER.exec(raw(text).replace(/^\t+/, ""));
}

/** Merapikan spasi; tab di depan/tengah dianggap spasi. */
function clean(text: string): string {
  return text.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
}

/** "TATA IBADAH HARI MINGGU" → "Tata Ibadah Hari Minggu" (teks campuran dibiarkan). */
export function titleCase(text: string): string {
  if (/[a-z]/.test(text)) return text;
  return text
    .toLowerCase()
    .split(" ")
    .map((w, i) => {
      if (ROMAN.test(w)) return w.toUpperCase();
      if (i > 0 && SMALL_WORDS.has(w)) return w;
      return w.replace(/^(\p{L})/u, (c) => c.toUpperCase());
    })
    .join(" ");
}

export function parseIndonesianDate(text: string): string | null {
  const m = DATE.exec(text);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toLowerCase()) + 1;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** "Kita Berdoa : ..." → "Kita Berdoa" (tempat isian kosong di naskah). */
function stripPlaceholder(text: string): string {
  return text.replace(/\s*[:\-–]?\s*(\.{2,}|…)+\s*$/u, "").replace(/\s*:\s*$/, "").trim();
}

interface SongHeader {
  book?: string;
  number?: string;
  verses?: string;
  title: string;
}

export function parseSongLine(text: string): SongHeader | null {
  const m = SONG_PREFIX.exec(clean(text));
  if (!m) return null;
  const rest = m[2];
  const code = SONG_CODE.exec(rest);
  if (!code && !/^menyanyi/i.test(m[1])) return null;
  const rawTitle = (code ? code[4] : rest).replace(/^["“]|["”.]+$/g, "").trim();
  return {
    book: code?.[1].toUpperCase(),
    number: code?.[2],
    verses: code?.[3]?.replace(/\s+/g, "").replace(/[-–]+$/, "") || undefined,
    title: titleCase(rawTitle) || (code ? `${code[1].toUpperCase()} ${code[2]}` : "Lagu"),
  };
}

interface Heading {
  title: string;
  note: string | null;
}

function parseHeading(p: DocParagraph): Heading | null {
  const text = clean(p.text);
  if (!text || text.length > 100 || speakerOf(p.text) || parseSongLine(text)) return null;
  const styled = /heading|judul/i.test(p.style ?? "");
  if (!styled && p.bold === "none") return null;
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(text);
  const title = (m ? m[1] : text).trim();
  if (!title) return null;
  const letters = title.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "").length / Math.max(letters.length, 1);
  const short = title.length <= 60 && !/[.:;,!?]$/.test(title);
  const note = m ? m[2].trim() || null : null;
  if (styled || upper >= 0.6) return { title, note };
  // Sebagian tebal (mis. keterangan dalam kurung tidak tebal): hanya bila ada keterangan.
  if (short && (p.bold === "all" || note)) return { title, note };
  return null;
}

/** Membangun lirik berformat [V1]/[C] dan urutan tampil dari baris lagu di dokumen. */
export function buildLyrics(lines: { text: string; numbered: boolean }[]): { lyrics: string; sequence: string | null } {
  const sections: { key: string; lines: string[]; repeatChorus: boolean }[] = [];
  let verse = 0;
  let chorus = false;
  let skippingRepeat = false;
  const current = () => sections[sections.length - 1];

  for (const { text: raw, numbered: listed } of lines) {
    let text = clean(raw);
    if (!text) continue;
    let numbered = listed;
    // Nomor bait yang diketik manual (bukan penomoran Word) juga membuka bait baru, asal urut.
    const typed = TYPED_VERSE.exec(text);
    if (typed && Number(typed[1]) === verse + 1) {
      text = typed[2];
      numbered = true;
    }
    const refrain = REFRAIN_START.exec(text);
    if (refrain) {
      text = text.slice(refrain[0].length).trim();
      if (chorus) {
        // Reff ditulis ulang: cukup diulang lewat urutan tampil.
        if (current()) current().repeatChorus = true;
        skippingRepeat = true;
        continue;
      }
      chorus = true;
      skippingRepeat = false;
      sections.push({ key: "C", lines: [], repeatChorus: false });
    } else if (numbered || !current() || (skippingRepeat && numbered)) {
      verse += 1;
      skippingRepeat = false;
      sections.push({ key: `V${verse}`, lines: [], repeatChorus: false });
    } else if (skippingRepeat) {
      continue;
    }
    const end = REFRAIN_END.exec(text);
    if (end && current().key !== "C") {
      text = text.slice(0, end.index).trim();
      current().repeatChorus = true;
    }
    if (text) current().lines.push(text);
  }

  const filled = sections.filter((s) => s.lines.length > 0);
  const lyrics = filled.map((s) => `[${s.key}]\n${s.lines.join("\n")}`).join("\n\n");
  if (!chorus) return { lyrics, sequence: null };
  const sequence: string[] = [];
  for (const s of filled) {
    sequence.push(s.key);
    if (s.repeatChorus && s.key !== "C") sequence.push("C");
  }
  return { lyrics, sequence: sequence.join(" ") };
}

interface FoundReference {
  /** Ditulis rapi, mis. "Yeremia 31:1-14". */
  text: string;
  /** Teks sebelum referensi, mis. "Marilah kita membaca Alkitab :". */
  leading: string;
  /** Teks berarti setelah referensi (ayat yang dikutip langsung di naskah). */
  trailing: string;
}

/**
 * Referensi yang merupakan perintah membaca ("… membaca Alkitab : Yeremia 31:1-14"),
 * bukan kutipan yang ayatnya sudah tertulis atau rujukan di akhir kutipan panjang.
 */
export function isReading(ref: FoundReference): boolean {
  return ref.trailing.length < 15 && (/:\s*$/.test(ref.leading) || ref.leading.length < 60);
}

const REFERENCE_IN_TEXT =
  /((?:[1-3]\s*)?\p{L}[\p{L}\-]*(?:\s+\p{L}[\p{L}\-]*){0,3})\s+(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/gu;

/** Coba nama kitab terpanjang dulu: "Kisah Para Rasul", "1 Korintus", "Yeremia". */
function bookFromWords(words: string[]): number | null {
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    const book = resolveBookExact(words.slice(-n).join(" "));
    if (book) return book;
  }
  return null;
}

function countLeadingNonBook(words: string[]): number {
  for (let n = Math.min(4, words.length); n >= 1; n--) {
    if (resolveBookExact(words.slice(-n).join(" "))) return words.length - n;
  }
  return words.length;
}

/** Mencari referensi Alkitab di kalimat, mis. "membaca Alkitab : YEREMIA 31 : 1 - 14". */
export function findReferences(text: string): FoundReference[] {
  const found: FoundReference[] = [];
  for (const m of text.matchAll(REFERENCE_IN_TEXT)) {
    const words = m[1].split(/\s+/);
    const book = bookFromWords(words);
    if (!book) continue;
    const end = m[4] && m[4] !== m[3] ? `-${m[4]}` : "";
    const trailing = text
      .slice((m.index ?? 0) + m[0].length)
      .replace(/^[\s.,;:"“”'’()]+/, "")
      .trim();
    // Kata di depan nama kitab (mis. "Alkitab" pada "membaca Alkitab YEREMIA") bukan bagian referensi.
    const bookWords = words.length - countLeadingNonBook(words);
    const leading = (text.slice(0, m.index ?? 0) + words.slice(0, words.length - bookWords).join(" ")).trim();
    found.push({ text: `${bookDisplayName(book)} ${m[2]}:${m[3]}${end}`, leading, trailing });
  }
  return found;
}

/** Baris yang hanya label (mis. "Penyelenggara Ibadah :") untuk paragraf berikutnya. */
function labelOnly(text: string): boolean {
  return text.length <= 40 && /:\s*$/.test(text) && !/\d/.test(text);
}

export function parseLiturgy(paragraphs: DocParagraph[]): ServiceDraft {
  const items: ServiceItemDraft[] = [];
  let i = 0;

  // --- Kepala dokumen: paragraf rata tengah di awal.
  const header: string[] = [];
  let date: string | null = null;
  for (; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const text = clean(p.text);
    if (!text) continue;
    if (p.align !== "center") break;
    const d = parseIndonesianDate(text);
    if (d && !date) date = d;
    else header.push(titleCase(text));
  }
  const title = header.join(" · ") || "Ibadah";

  // --- Isi
  interface TextItem {
    title: string;
    subtitle: string | null;
    slides: string[];
    content: boolean;
    /** Slide terakhir berisi baris P yang belum dipasangkan dengan J. */
    openLeader: boolean;
    /** Sudah ada baris kosong setelah judul: judul berikutnya tidak digabung. */
    closed?: boolean;
  }
  let current: TextItem | null = null;
  let section: Heading | null = null;
  let pendingRole: string | null = null;

  const flush = () => {
    if (current && current.slides.length > 0) {
      items.push({
        kind: "text",
        title: current.title,
        subtitle: current.subtitle,
        body: current.slides.join("\n\n"),
        sequence: null,
      });
    }
    current = null;
  };

  const ensureText = (): TextItem => {
    if (!current) {
      const base = section ? titleCase(section.title) : "Liturgi";
      current = { title: `${base} (lanjutan)`, subtitle: null, slides: [], content: false, openLeader: false };
    }
    return current;
  };

  const addSlides = (texts: string[], role: string | null) => {
    const item = ensureText();
    const people = role !== null && PEOPLE_ROLE.test(role.replace(/\s+/g, ""));
    // Jawaban jemaat yang pendek digabung dengan baris pemimpin sebelumnya.
    if (people && item.openLeader && texts.length === 1 && texts[0].length <= 80) {
      item.slides[item.slides.length - 1] += `\n${role}: ${texts[0]}`;
      item.openLeader = false;
      item.content = true;
      return;
    }
    for (const t of texts) item.slides.push(role ? `${role}: ${t}` : t);
    item.openLeader = role !== null && !people && texts.length === 1;
    item.content = true;
  };

  const startSong = (song: SongHeader, lines: { text: string; numbered: boolean }[]) => {
    // Bagian yang baru berisi judul (mis. "NYANYIAN PENUTUP") menjadi keterangan lagu.
    let context: string | null = null;
    const empty = current as TextItem | null;
    if (empty && !empty.content) {
      context = [section ? titleCase(section.title) : null, section?.note].filter(Boolean).join(" · ") || null;
      current = null;
    } else {
      flush();
    }
    const code = song.book && song.number ? `${song.book} ${song.number}${song.verses ? `:${song.verses}` : ""}` : null;
    const { lyrics, sequence } = buildLyrics(lines);
    items.push({
      kind: "song",
      title: song.title,
      subtitle: [code, context].filter(Boolean).join(" · ") || null,
      body: lyrics,
      sequence,
      songBook: song.book,
      songNumber: song.number,
    });
  };

  /**
   * Baris lirik setelah judul lagu: sampai baris kosong, judul bagian, lagu lain, atau baris P/J.
   * Baris kosong yang diikuti bait bernomor berikutnya (penomoran Word atau "2. …") tidak mengakhiri lagu.
   */
  const collectLyrics = () => {
    const lines: { text: string; numbered: boolean }[] = [];
    let verses = 0;
    while (i + 1 < paragraphs.length) {
      const next = paragraphs[i + 1];
      const text = clean(next.text);
      if (!text && lines.length) {
        let j = i + 1;
        while (j < paragraphs.length && !clean(paragraphs[j].text)) j++;
        const after = paragraphs[j];
        const typed = after ? TYPED_VERSE.exec(clean(after.text)) : null;
        const nextVerse = after && !parseHeading(after) && !parseSongLine(clean(after.text)) && !speakerOf(after.text) && (
          (after.numbered && lines.some((l) => l.numbered)) || (typed && Number(typed[1]) === Math.max(verses, 1) + 1)
        );
        if (!nextVerse) break;
        i = j - 1;
        continue;
      }
      const typedHere = TYPED_VERSE.exec(text);
      if (typedHere && Number(typedHere[1]) === verses + 1) verses += 1;
      else if (next.numbered) verses += 1;
      if (!text || parseHeading(next) || parseSongLine(text) || speakerOf(next.text)) break;
      lines.push({ text: next.text, numbered: next.numbered });
      i++;
    }
    return lines;
  };

  for (; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const text = clean(p.text);
    if (!text) {
      if (current) {
        (current as TextItem).openLeader = false;
        (current as TextItem).closed = true;
      }
      pendingRole = null;
      continue;
    }

    const song = parseSongLine(text);
    if (song) {
      startSong(song, collectLyrics());
      continue;
    }

    const heading = parseHeading(p);
    if (heading) {
      const quoted = QUOTED.exec(heading.title);
      if (quoted) {
        // Judul dalam tanda kutip diikuti baris lirik = lagu tanpa nomor.
        const lines = collectLyrics();
        if (lines.length > 0) {
          startSong({ title: titleCase(quoted[1]) }, lines);
          continue;
        }
      }
      const previous = current as TextItem | null;
      // Judul yang langsung diikuti judul lain (mis. PERSIAPAN → PANGGILAN BERIBADAH) digabung.
      const carried = previous && !previous.content && !previous.closed ? previous.slides : [];
      if (!carried.length) flush();
      section = heading;
      pendingRole = null;
      current = {
        title: titleCase(heading.title),
        subtitle: heading.note,
        slides: [...carried, heading.note ? `# ${heading.title}\n${heading.note}` : `# ${heading.title}`],
        content: false,
        openLeader: false,
      };
      continue;
    }

    let role: string | null = null;
    let body = text;
    const speaker = speakerOf(p.text);
    if (speaker) {
      role = speaker[1].replace(/\s+/g, "").toUpperCase();
      body = speaker[2];
    } else if (labelOnly(text)) {
      // "Penyelenggara Ibadah :" → paragraf berikutnya dibacakan pemimpin.
      pendingRole = "P";
      continue;
    }

    // Gabungkan baris lanjutan yang diawali tab (mis. teks berkat).
    while (i + 1 < paragraphs.length && /^\t/.test(paragraphs[i + 1].text) && clean(paragraphs[i + 1].text)) {
      const next = clean(paragraphs[i + 1].text);
      if (speakerOf(paragraphs[i + 1].text)) break;
      body += ` ${next}`;
      i++;
    }

    // "P+J  Pengakuan Iman Rasuli :" → paragraf berikutnya dibaca oleh peran yang sama.
    const introducesNext = /:\s*$/.test(clean(body));
    body = stripPlaceholder(clean(body));

    // Daftar bernomor yang pendek (mis. pokok doa) menjadi satu slide.
    if (p.numbered && !speaker && body && body.length <= 60) {
      pendingRole = null;
      const group = [body];
      while (i + 1 < paragraphs.length && paragraphs[i + 1].numbered) {
        const next = stripPlaceholder(clean(paragraphs[i + 1].text));
        if (!next || next.length > 60) break;
        group.push(next);
        i++;
      }
      addSlides([group.join("\n")], null);
      continue;
    }

    if (!speaker && pendingRole) role = pendingRole;
    pendingRole = introducesNext && role ? role : null;
    if (!body) continue;

    addSlides(splitLongText(body), role);

    // Bacaan Alkitab tanpa kutipan ayat → butir Alkitab tersendiri.
    const readings = findReferences(body).filter(isReading);
    if (readings.length > 0) {
      flush();
      for (const r of readings) {
        items.push({ kind: "bible", title: r.text, subtitle: section ? titleCase(section.title) : null, body: r.text, sequence: null });
      }
    }
  }
  flush();

  return { title, date, items: withSpecialSlides(items, paragraphs) };
}

const SERMON_TITLE = /^(khotbah|kotbah|khotbah\s*\/\s*renungan|renungan|pemberitaan\s+firman(\s+tuhan)?)$/i;
const PRAISE_TITLE = /^(puji-?pujian|pujian|nyanyian\s+jemaat|nyanyian|paduan\s+suara|vokal\s+grup|vocal\s+group|kidung\s+pujian)\b/i;

/** Hanya judul bagian (dan keterangannya), tanpa isi lain. */
function headingOnly(body: string): boolean {
  const parts = body.split(/\n\s*\n/).filter((p) => p.trim());
  return parts.length === 1 && parts[0].trim().startsWith("# ") && parts[0].split("\n").length <= 2;
}

/**
 * Bagian KHOTBAH menjadi slide khotbah (judul, ayat dari bacaan sebelumnya,
 * tema, pelayan firman); judul pujian tanpa isi, mis. "Nyanyian Jemaat
 * (sebelum khotbah)", menjadi slide puji-pujian.
 */
function withSpecialSlides(items: ServiceItemDraft[], paragraphs: DocParagraph[]): ServiceItemDraft[] {
  let preacher = "";
  for (const p of paragraphs) {
    const text = clean(p.text);
    const line = speakerOf(p.text)?.[2] ?? text;
    const m = PREACHER_LABEL.exec(clean(line));
    if (m && clean(line).slice(m[0].length).trim()) {
      preacher = clean(line).slice(m[0].length).trim();
      break;
    }
  }
  const out: ServiceItemDraft[] = [];
  items.forEach((item, index) => {
    if (item.kind !== "text") {
      out.push(item);
      return;
    }
    const baseTitle = item.title.replace(/\s*\(lanjutan\)$/i, "").trim();
    if (SERMON_TITLE.test(baseTitle)) {
      const lines = item.body.split("\n");
      let theme = "";
      let ownPreacher = "";
      const rest: string[] = [];
      for (const raw of lines) {
        const line = (splitRole(raw)?.text ?? raw).trim();
        const themeMatch = /^tema(?:\s+khotbah)?\s*[:：]\s*(.+)$/i.exec(line);
        const preacherMatch = PREACHER_LABEL.exec(line);
        if (themeMatch && !theme) theme = themeMatch[1].trim();
        else if (preacherMatch && line.slice(preacherMatch[0].length).trim()) ownPreacher = line.slice(preacherMatch[0].length).trim();
        else if (!raw.startsWith("# ")) rest.push(raw);
      }
      const reading = [...items.slice(0, index)].reverse().find((i) => i.kind === "bible");
      out.push({
        ...item,
        title: titleCase(baseTitle),
        body: sermonBody({ reference: reading?.title ?? "", theme, preacher: ownPreacher || preacher }),
      });
      // Isi lain di bagian khotbah tetap ada sebagai slide biasa sesudahnya.
      const leftover = rest.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      if (leftover) out.push({ kind: "text", title: `${titleCase(baseTitle)} (lanjutan)`, subtitle: null, body: leftover, sequence: null });
      return;
    }
    const label = [baseTitle, item.subtitle].filter(Boolean).join(" ");
    if (PRAISE_TITLE.test(baseTitle) && headingOnly(item.body)) {
      const moment = praiseMoment(label);
      const rest = baseTitle.replace(PRAISE_TITLE, "").trim();
      const subtitle = moment ?? (rest ? titleCase(rest) : item.subtitle ? titleCase(item.subtitle) : "");
      out.push({
        ...item,
        ...(moment ? { title: "Puji-pujian", subtitle: moment } : {}),
        body: praiseBody(subtitle),
      });
      return;
    }
    out.push(item);
  });
  return out;
}
