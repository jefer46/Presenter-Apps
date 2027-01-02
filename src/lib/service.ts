// Mengubah butir susunan ibadah menjadi deck slide, termasuk mengambil
// ayat untuk butir Alkitab dari Alkitab yang diimpor.

import { api } from "./api";
import { bookDisplayName, normalizeBookName } from "./bibleBooks";
import { getLyricLines, bibleDeck, songCodeOf, songDisplayTitle, withReadingTitle, withSongTitle, type Deck } from "./deck";
import { buildSlides } from "./lyrics";
import { layoutOfSection } from "./sermon";
import { parseReferenceInput } from "./reference";
import { DEFAULT_CLOSING_TEXT, autoCoverText } from "./themes";
import type { Service, ServiceInput, ServiceItem, ServiceItemInput } from "./types";
import { t } from "./i18n";
import { wartaSlides } from "./warta";

export const PREFERRED_BIBLE_KEY = "presenter.bibleId";

export function itemKey(item: Pick<ServiceItem, "id">): string {
  return `item:${item.id}`;
}

/** Kunci deck slide sampul dan penutup (selalu ada di awal dan akhir ibadah). */
export const COVER_KEY = "service:cover";
export const CLOSING_KEY = "service:closing";

export function coverText(service: Pick<Service, "title" | "coverText">): string {
  return service.coverText ?? autoCoverText(service.title);
}

export function closingText(service: Pick<Service, "closingText">): string {
  return service.closingText ?? DEFAULT_CLOSING_TEXT;
}

/** Teks kecil di bawah sampul: buatan sendiri, kosong (disembunyikan), atau tanggal ibadah. */
export function coverCaption(service: Pick<Service, "date" | "coverCaption">): string {
  return service.coverCaption ?? formatDate(service.date);
}

export function coverDeck(service: Service): Deck {
  return {
    key: COVER_KEY,
    title: t("Sampul"),
    style: service.coverStyle ?? null,
    slides: [
      {
        index: 0,
        sectionKey: "cover",
        label: t("Sampul"),
        text: coverText(service),
        caption: coverCaption(service) || undefined,
        layout: "cover",
      },
    ],
  };
}

export function closingDeck(service: Service): Deck {
  return {
    key: CLOSING_KEY,
    title: t("Penutup"),
    style: service.closingStyle ?? null,
    slides: [{ index: 0, sectionKey: "closing", label: t("Penutup"), text: closingText(service), layout: "closing" }],
  };
}

/** Lirik dari tata ibadah dipakai lebih dulu; bila kosong, lirik dari pustaka. */
function songSource(item: ServiceItem): { lyrics: string; sequence: string | null } {
  if (item.body.trim()) return { lyrics: item.body, sequence: item.sequence };
  return { lyrics: item.song?.lyrics ?? "", sequence: item.sequence ?? item.song?.sequence ?? null };
}

/** Nama terjemahan Alkitab (mis. "TB") yang tersimpan di butir lama tidak ditampilkan. */
export function shownSubtitle(item: { kind: string; subtitle: string | null }): string | null {
  if (item.kind === "bible" && item.subtitle && /^[A-Z0-9-]{2,8}$/.test(item.subtitle.trim())) return null;
  return item.subtitle;
}

export function serviceItemDeck(item: ServiceItem, bible?: Deck): Deck {
  const base = {
    key: itemKey(item),
    title: item.title || "(tanpa judul)",
    subtitle: shownSubtitle(item) ?? undefined,
    style: item.style ?? null,
  };
  if (item.kind === "bible") return { ...base, slides: bible?.slides ?? [] };
  // Warta Jemaat: slide dari isian terstruktur, tanpa latar/gaya ibadah.
  if (item.kind === "warta") return { ...base, style: null, slides: wartaSlides(item.body) };
  // Foto/video utuh: satu slide tanpa teks; medianya dipasang pemanggil (mediaItemBackground).
  if (item.kind === "media") return { ...base, style: null, slides: [{ index: 0, sectionKey: "media", label: base.title, text: "" }] };
  if (item.kind === "song") {
    const { lyrics, sequence } = songSource(item);
    const code = songCodeOf(item.subtitle) ?? songCodeOf([item.song?.book, item.song?.number].filter(Boolean).join(" "));
    return { ...base, slides: withSongTitle(buildSlides(lyrics, sequence, getLyricLines()), base.title, code) };
  }
  const slides = buildSlides(item.body, null, getLyricLines());
  // Butir tanpa teks tetapi berlatar gambar (mis. slide foto dari PowerPoint) tetap punya satu slide.
  if (slides.length === 0 && item.backgroundId != null) {
    return { ...base, slides: [{ index: 0, sectionKey: "image", label: base.title, text: "" }] };
  }
  return {
    ...base,
    slides: slides.map((s, i) => {
      const layout = layoutOfSection(s.sectionKey);
      return {
        ...s,
        ...(layout ? { layout } : {}),
        label: s.sectionKey ? s.label : `${base.title}${slides.length > 1 ? ` (${i + 1}/${slides.length})` : ""}`,
      };
    }),
  };
}

/** Mengambil ayat untuk semua butir Alkitab, memakai versi pilihan operator. */
type BibleContext = {
  bible: Awaited<ReturnType<typeof api.listBibles>>[number];
  books: Awaited<ReturnType<typeof api.bibleBooks>>;
  aliases: Map<string, number>;
};

/** Alkitab pilihan (atau yang pertama) di komputer ini; null bila belum ada yang diimpor. */
async function bibleContext(): Promise<BibleContext | null> {
  const bibles = await api.listBibles();
  const preferred = Number(localStorage.getItem(PREFERRED_BIBLE_KEY));
  const bible = bibles.find((b) => b.id === preferred) ?? bibles[0];
  if (!bible) return null;
  const books = await api.bibleBooks(bible.id);
  return { bible, books, aliases: new Map(books.map((b) => [normalizeBookName(b.name), b.book])) };
}

async function passageDeck(ctx: BibleContext, text: string): Promise<Deck | null> {
  const parsed = parseReferenceInput(text, ctx.aliases);
  if (parsed.kind !== "reference") return null;
  const ref = parsed.reference;
  const verses = await api.biblePassage({
    bibleId: ctx.bible.id,
    book: ref.book,
    startChapter: ref.startChapter,
    startVerse: ref.startVerse ?? 1,
    endChapter: ref.endChapter,
    endVerse: ref.endVerse ?? 999,
  });
  const name = bookDisplayName(ref.book, ctx.bible.language, ctx.books.find((b) => b.book === ref.book)?.name);
  return withReadingTitle(bibleDeck(verses, ref, name, ctx.bible.name), t("Pembacaan Alkitab"));
}

/** Hasil mencari satu referensi (untuk pratinjau di editor bacaan Alkitab). */
export type BibleLookup =
  | { status: "ok"; deck: Deck }
  | { status: "no-bible" }
  | { status: "invalid" }
  | { status: "not-found"; bibleName: string };

export async function lookupBibleReference(reference: string): Promise<BibleLookup> {
  const ctx = await bibleContext();
  if (!ctx) return { status: "no-bible" };
  if (parseReferenceInput(reference, ctx.aliases).kind !== "reference") return { status: "invalid" };
  const deck = await passageDeck(ctx, reference);
  return deck && deck.slides.length > 0 ? { status: "ok", deck } : { status: "not-found", bibleName: ctx.bible.name };
}

/** Isi awal "Ketik ayat sendiri": slide judul Pembacaan Alkitab + referensi, lalu ayat. */
export function readingTextTemplate(reference: string): string {
  return `# ${t("Pembacaan Alkitab")}\n${reference.trim()}\n\n`;
}

export async function resolveBibleItems(service: Service): Promise<Map<number, Deck>> {
  const result = new Map<number, Deck>();
  const items = service.items.filter((i) => i.kind === "bible");
  if (items.length === 0) return result;
  const ctx = await bibleContext();
  if (!ctx) return result;
  for (const item of items) {
    const deck = await passageDeck(ctx, item.body || item.title);
    if (deck) result.set(item.id, deck);
  }
  return result;
}

export function toItemInput(item: ServiceItem): ServiceItemInput {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    subtitle: item.subtitle,
    body: item.body,
    songId: item.songId,
    sequence: item.sequence,
    backgroundId: item.backgroundId,
    style: item.style,
    slideBackgrounds: item.slideBackgrounds ?? null,
    slideLayers: item.slideLayers ?? null,
  };
}

export function toServiceInput(service: Service, items: ServiceItemInput[] = service.items.map(toItemInput)): ServiceInput {
  return {
    id: service.id,
    title: service.title,
    date: service.date,
    theme: service.theme,
    coverText: service.coverText,
    coverCaption: service.coverCaption ?? null,
    closingText: service.closingText,
    backgroundId: service.backgroundId,
    coverStyle: service.coverStyle,
    closingStyle: service.closingStyle,
    coverBackground: service.coverBackground ?? null,
    closingBackground: service.closingBackground ?? null,
    coverLayer: service.coverLayer ?? null,
    closingLayer: service.closingLayer ?? null,
    source: service.source ?? null,
    createdAt: service.createdAt ?? null,
    items,
  };
}

/**
 * Mengganti judul lagu yang tampil di slide untuk semua butir lagu ibadah
 * yang judulnya sama (kata "Menyanyi" di depan judul dipertahankan).
 */
export function renameSongTitle(input: ServiceInput, from: string, to: string): ServiceInput {
  const next = to.trim();
  const key = from.trim().toLocaleLowerCase();
  if (!next || !key) return input;
  return {
    ...input,
    items: input.items.map((item) => {
      if (item.kind !== "song" || songDisplayTitle(item.title).toLocaleLowerCase() !== key) return item;
      const shown = songDisplayTitle(item.title);
      const at = item.title.lastIndexOf(shown);
      const title = at >= 0 ? item.title.slice(0, at) + next + item.title.slice(at + shown.length) : next;
      return { ...item, title };
    }),
  };
}

/** Minggu berikutnya (atau hari ini bila hari Minggu), format YYYY-MM-DD. */
export function nextSunday(from = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Tanggal panjang; `loc` bawaan id-ID karena tampil di slide sampul. */
export function formatDate(date: string | null, loc = "id-ID"): string {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
