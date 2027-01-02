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
  /** Nama file asal impor; null = ditambahkan manual. */
  source: string | null;
  updatedAt: string;
}

/** Kelompok pustaka lagu per file impor (null = lagu manual). */
export interface SongSource {
  source: string | null;
  count: number;
}

export interface SongInput {
  id?: number;
  title: string;
  book?: string | null;
  number?: string | null;
  author?: string | null;
  lyrics: string;
  sequence?: string | null;
  /** Nama file asal (hanya untuk lagu baru dari impor). */
  source?: string | null;
}

/** Hasil impor banyak lagu (lihat db::SongImportReport). */
export interface SongImportReport {
  /** Id lagu per masukan: lagu baru atau lagu yang sudah ada (0 = tidak sah). */
  ids: number[];
  added: number;
  skipped: number;
}

export type LiveMode = "normal" | "black" | "clear" | "logo" | "countdown";

export interface LiveSlide {
  text: string;
  label: string;
  title: string;
  /** Keterangan kecil di bawah slide, mis. "Yohanes 3:16 (TB)". */
  caption?: string | null;
  /** Id tema tampilan (lihat themes.ts). */
  theme?: string | null;
  layout?: SlideLayout | null;
  /** Foto/video latar; tanpa nilai = latar tema. */
  background?: LiveMedia | null;
  /** Judul & nomor lagu di atas lirik. */
  songTitle?: string | null;
  songCode?: string | null;
  /** Gaya teks khusus butir ini (huruf, ukuran, warna). */
  style?: SlideStyle | null;
  /** Lapisan bebas: kotak teks, gambar/video, bentuk (media sudah dibuka). */
  layer?: SlideLayer | null;
}

/** Gaya teks slide; kosong = ikut tema dan pengaturan. */
export interface SlideStyle {
  /** Nama huruf dari SLIDE_FONTS (display.ts). */
  font?: string | null;
  /** Pengali ukuran teks, 0,6–1,6. */
  size?: number | null;
  /** Warna teks, "#rrggbb". */
  color?: string | null;
  /** Latar warna polos "#rrggbb" (menggantikan latar tema dan foto/video). */
  background?: string | null;
  /** Garis tepi huruf "#rrggbb"; "none" = tanpa garis tepi walau ada bawaan pengaturan. */
  outline?: string | null;
  /** Tebal garis tepi, persen ukuran huruf (1–15). */
  outlineWidth?: number | null;
  /** Template, desain judul lagu, dan warna P/J/P+J (lihat slideDesign.ts). */
  design?: SlideDesign | null;
}

/** Desain bawaan (id) dengan warna bagian yang diubah pengguna. */
export interface DesignRef {
  id: string;
  colors?: Record<string, string>;
}

/** Tampilan pilihan slide (sama dengan struct Rust SlideDesign). */
export interface SlideDesign {
  template?: DesignRef | null;
  /** Desain judul lagu di atas lirik. */
  song?: DesignRef | null;
  /** "leader", "leaderText", "leaderLine", dan seterusnya → "#rrggbb". */
  roles?: Record<string, string>;
}

/** Latar khusus satu slide, sampul, atau penutup (sama dengan enum Rust SlideBackground). */
export type SlideBackground =
  | { kind: "theme" }
  | { kind: "color"; color: string }
  | { kind: "media"; mediaId: number };

/** Latar per slide: nomor slide (mulai 0, setelah dipecah) → latar. */
export type SlideBackgrounds = Record<string, SlideBackground>;

/**
 * Satu benda di editor slide bebas (sama dengan struct Rust SlideElement).
 * Posisi/ukuran dalam persen lebar/tinggi slide; huruf dalam persen tinggi slide.
 */
export interface SlideElement {
  id: string;
  kind: "text" | "media" | "shape";
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
  opacity?: number | null;
  text?: string | null;
  font?: string | null;
  size?: number | null;
  color?: string | null;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right" | null;
  valign?: "top" | "middle" | "bottom" | null;
  shadow?: boolean;
  underline?: boolean;
  /** Garis tepi huruf (outline) "#rrggbb" dan tebalnya (cqh, 0–2). */
  outline?: string | null;
  outlineWidth?: number | null;
  mediaId?: number | null;
  /** Media yang sudah dibuka, hanya untuk tampilan (tidak disimpan). */
  media?: LiveMedia | null;
  fit?: "cover" | "contain" | null;
  shape?: "rect" | "ellipse" | "line" | "triangle" | "diamond" | "arrow" | "star" | null;
  fill?: string | null;
  stroke?: string | null;
  strokeWidth?: number | null;
  radius?: number | null;
}

/** Lapisan bebas satu slide. */
export interface SlideLayer {
  /** Teks tata letak tema disembunyikan; isi slide dari kotak teks sendiri. */
  hideText: boolean;
  elements: SlideElement[];
  /** Template, desain judul lagu, dan warna P/J/P+J khusus slide ini. */
  design?: SlideDesign | null;
}

/** Pengaturan "Tema Saya" (sama dengan struct Rust ThemeConfig). */
export interface CustomThemeConfig {
  /** Latar sampul dan penutup (juga isi bila contentMediaId kosong). */
  mediaId?: number | null;
  contentMediaId?: number | null;
  /** Penggelapan latar, 0–80 persen. */
  dim?: number;
  position?: "center" | "left" | "right" | null;
  vertical?: "top" | "middle" | "bottom" | null;
  textColor?: string | null;
  headingColor?: string | null;
  accentColor?: string | null;
  font?: string | null;
  titleFont?: string | null;
  shadow?: boolean;
  tone?: "dark" | "light" | null;
}

export interface CustomTheme {
  id: number;
  name: string;
  config: CustomThemeConfig;
}

/** Lapisan per slide: nomor slide (mulai 0, setelah dipecah) → lapisan. */
export type SlideLayers = Record<string, SlideLayer>;

/** Foto/video yang tampil di layar (sama dengan struct Rust LiveMedia). */
export interface LiveMedia {
  kind: MediaKind;
  /** URL hasil convertFileSrc. */
  src: string;
  poster?: string | null;
  /** Penggelapan dalam persen (0–90). */
  dim: number;
  fit?: "cover" | "contain" | null;
  /** Diputar dengan suara (tayangan video), bukan latar bisu. */
  sound?: boolean;
  loop?: boolean;
}

export interface Countdown {
  /** Waktu target, milidetik sejak epoch. */
  until: number;
  title: string;
  theme?: string | null;
  background?: LiveMedia | null;
}

export type MediaKind = "image" | "video";

export interface Media {
  id: number;
  kind: MediaKind;
  name: string;
  /** Path absolut di komputer. */
  path: string;
  thumbPath: string | null;
  dim: number;
  missing: boolean;
}

/** Musik latar atau iringan di pustaka audio. */
export interface Audio {
  id: number;
  name: string;
  path: string;
  missing: boolean;
}

export interface MonitorInfo {
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  primary: boolean;
}

/** Bagian template: sampul, isi, atau penutup. */
/** "reading" = slide judul pembacaan Alkitab (judul besar + referensi). */
/** "warta" = halaman Warta Jemaat (teks slide = halaman JSON, lihat warta.ts). */
export type SlideLayout = "cover" | "content" | "closing" | "reading" | "sermon" | "praise" | "warta";
/** Tata letak yang dipakai template tema (sampul, isi, penutup). */
export type TemplateLayout = Exclude<SlideLayout, "reading" | "sermon" | "praise" | "warta">;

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
  /** Slide berikutnya, untuk layar panggung. */
  next?: LiveSlide | null;
  message?: string | null;
  countdown?: Countdown | null;
  /** Lapisan latar dibersihkan: teks di atas hitam. */
  hideBackground?: boolean;
  /** Props di pojok layar. */
  props?: { logo: boolean; clock: boolean };
}

/** "media" = foto/video utuh (lihat mediaItem.ts). */
export type ServiceItemKind = "song" | "text" | "bible" | "warta" | "media";

export interface ServiceItem {
  id: number;
  kind: ServiceItemKind;
  title: string;
  subtitle: string | null;
  body: string;
  songId: number | null;
  sequence: string | null;
  /** Foto/video latar khusus butir; null = ikut latar ibadah. */
  backgroundId: number | null;
  song: Song | null;
  /** Huruf/ukuran/warna khusus butir; null = ikut tema dan pengaturan. */
  style: SlideStyle | null;
  /** Latar khusus slide tertentu; null = semua slide ikut latar butir. */
  slideBackgrounds?: SlideBackgrounds | null;
  /** Lapisan bebas per slide (editor slide bebas). */
  slideLayers?: SlideLayers | null;
}

export interface Service {
  id: number;
  title: string;
  date: string | null;
  /** Id tema; null = tema bawaan operator. */
  theme: string | null;
  /** Teks slide sampul; null = otomatis dari judul dan tanggal. */
  coverText: string | null;
  /** Teks kecil di bawah sampul; null = tanggal ibadah, "" = tidak ditampilkan. */
  coverCaption?: string | null;
  /** Teks slide penutup; null = teks bawaan. */
  closingText: string | null;
  /** Foto/video latar seluruh ibadah; null = latar tema. */
  backgroundId: number | null;
  coverStyle: SlideStyle | null;
  closingStyle: SlideStyle | null;
  /** Latar khusus sampul/penutup; null = ikut latar ibadah. */
  coverBackground?: SlideBackground | null;
  closingBackground?: SlideBackground | null;
  coverLayer?: SlideLayer | null;
  closingLayer?: SlideLayer | null;
  /** Nama file asal bila dibuat dari impor Word/PowerPoint. */
  source?: string | null;
  createdAt?: string;
  items: ServiceItem[];
}

export interface ServiceSummary {
  id: number;
  title: string;
  date: string | null;
  itemCount: number;
  /** Nama file asal bila dibuat dari impor Word/PowerPoint. */
  source?: string | null;
  /** Waktu dibuat, UTC "YYYY-MM-DD HH:MM:SS". */
  createdAt?: string;
}

export interface ServiceItemInput {
  id?: number | null;
  kind: ServiceItemKind;
  title: string;
  subtitle?: string | null;
  body: string;
  songId?: number | null;
  sequence?: string | null;
  backgroundId?: number | null;
  style?: SlideStyle | null;
  slideBackgrounds?: SlideBackgrounds | null;
  slideLayers?: SlideLayers | null;
}

export interface ServiceInput {
  id?: number | null;
  title: string;
  date?: string | null;
  theme?: string | null;
  coverText?: string | null;
  coverCaption?: string | null;
  closingText?: string | null;
  backgroundId?: number | null;
  coverStyle?: SlideStyle | null;
  closingStyle?: SlideStyle | null;
  coverBackground?: SlideBackground | null;
  closingBackground?: SlideBackground | null;
  coverLayer?: SlideLayer | null;
  closingLayer?: SlideLayer | null;
  /** Nama file asal; null/kosong saat menyimpan ulang mempertahankan nilai lama. */
  source?: string | null;
  /** Hanya untuk memulihkan ibadah yang dihapus. */
  createdAt?: string | null;
  items: ServiceItemInput[];
}
