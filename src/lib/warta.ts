// Warta Jemaat: isian terstruktur (ibadah, tabel, pengumuman) yang diubah
// menjadi slide. Isi butir warta disimpan sebagai JSON di `body` butir ibadah;
// tiap slide membawa satu "halaman" (JSON) yang digambar oleh WartaSlide.

import type { Slide } from "./lyrics";

export type WartaTheme = "hijau" | "merah" | "biru" | "emas" | "kaca" | "kartu" | "natal" | "mini" | "ombak";

export const WARTA_THEMES: { id: WartaTheme; name: string; hint: string }[] = [
  { id: "hijau", name: "Hijau Pita", hint: "hijau, judul berbingkai" },
  { id: "merah", name: "Merah Pita", hint: "merah, judul berbingkai" },
  { id: "biru", name: "Biru Langit", hint: "biru muda, judul berbingkai" },
  { id: "emas", name: "Malam Emas", hint: "elegan, gelap" },
  { id: "kaca", name: "Kaca Modern", hint: "gradasi warna-warni" },
  { id: "kartu", name: "Kartu Jadwal", hint: "tanggal besar" },
  { id: "natal", name: "Natal Merah", hint: "musim Natal" },
  { id: "mini", name: "Minimal Putih", hint: "bersih, tegas" },
  { id: "ombak", name: "Ombak Biru", hint: "segar, cerah" },
];

export interface WartaPlaceRow {
  label: string;
  value: string;
}

/** Satu ibadah/kegiatan; namanya diketik sendiri (WKI, KPDP, Panji Yosua, …). */
export interface WartaService {
  id: string;
  name: string;
  /** Tanggal "YYYY-MM-DD"; hari ditulis otomatis. */
  date: string;
  /** Jam "14.00". */
  time: string;
  zone: string;
  /** Tambahkan "(2 Siang)" di belakang jam. */
  spoken: boolean;
  placeMode: "single" | "rows";
  place: string;
  rows: WartaPlaceRow[];
  note: string;
  /** Logo khusus ibadah ini (BIPRA, komisi, …): path gambar di pustaka Media. Kosong = logo gereja. */
  logo?: string | null;
}

export type WartaColumnType = "text" | "number" | "money" | "families";

export interface WartaColumn {
  title: string;
  type: WartaColumnType;
}

/** Isi sel: teks; untuk Rupiah angka polos, untuk keluarga nama per baris. */
export interface WartaCell {
  v: string;
  /** Jumlah dari berapa kali ibadah, mis. 2 → "(2x)". */
  x?: number;
}

export type WartaJoin = "stack" | "slash" | "amp";

export interface WartaTable {
  title: string;
  columns: WartaColumn[];
  rows: WartaCell[][];
  /** Baris TOTAL untuk kolom Rupiah. */
  total: boolean;
  /** Cara menampilkan beberapa keluarga dalam satu sel. */
  join: WartaJoin;
  /** Catatan kaki "(2x) = gabungan 2 kali ibadah" bila ada tanda kali. */
  footnote: boolean;
}

export type WartaSection =
  | { id: string; kind: "cover"; show: boolean; label: string; title: string; church: string; logo?: string | null }
  | { id: string; kind: "services"; show: boolean; label: string; services: WartaService[] }
  | { id: string; kind: "table"; show: boolean; label: string; table: WartaTable }
  | { id: string; kind: "announce"; show: boolean; label: string; title: string; text: string };

export interface WartaDoc {
  v: 1;
  theme: WartaTheme;
  /** Tanggal warta (biasanya Minggu) "YYYY-MM-DD". */
  date: string;
  /** Baris tabel per slide; 0 = otomatis. */
  rowsPerSlide: number;
  sections: WartaSection[];
}

// ---------- Halaman (isi satu slide) ----------

export interface WartaTableCell {
  lines: string[];
  x?: number;
}

export type WartaPage =
  | { k: "cover"; theme: WartaTheme; logo?: string | null; title: string; date: string; church: string }
  | {
      k: "service";
      theme: WartaTheme;
      logo?: string | null;
      name: string;
      date: string;
      /** Kotak tanggal besar (desain Kartu Jadwal): "SELASA" / "29" / "DES 2026". */
      tile?: { dow: string; day: string; month: string } | null;
      time: string;
      lines: WartaPlaceRow[];
      /** Satu tempat: "Tempat :" di baris sendiri, nama tempat di bawahnya. */
      stacked?: boolean;
      note: string;
    }
  | {
      k: "table";
      theme: WartaTheme;
      title: string;
      head: string[];
      align: ("c" | "l" | "r")[];
      /** Kolom yang punya tanda (2x): tiap selnya diberi ruang tanda di kanan angka agar angka tetap sejajar. */
      marks?: boolean[];
      rows: WartaTableCell[][];
      total: string[] | null;
      page: string;
      footnote: string | null;
      /** Pengecil huruf bila baris sangat tinggi (1 = normal). */
      shrink: number;
    }
  | { k: "announce"; theme: WartaTheme; logo?: string | null; title: string; lines: string[] };

// ---------- Tanggal & jam ----------

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function parseIso(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCMonth() === Number(m[2]) - 1 ? d : null;
}

export function toIso(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** "2026-12-29" → "Selasa, 29 Desember 2026" (hari dihitung sendiri). */
export function longDate(date: string): string {
  const d = parseIso(date);
  if (!d) return date.trim();
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "2026-12-29" → { dow: "SELASA", day: "29", month: "DES 2026" }. */
export function dateTile(date: string): { dow: string; day: string; month: string } | null {
  const d = parseIso(date);
  if (!d) return null;
  return {
    dow: DAYS[d.getUTCDay()].toUpperCase(),
    day: String(d.getUTCDate()),
    month: `${MONTHS[d.getUTCMonth()].slice(0, 3).toUpperCase()} ${d.getUTCFullYear()}`,
  };
}

export function addDays(date: string, days: number): string {
  const d = parseIso(date);
  if (!d) return date;
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/** Minggu terdekat (hari ini bila Minggu), dari tanggal lokal komputer. */
export function nextSunday(now = new Date()): string {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return toIso(d);
}

/** "14.00" → "2 Siang"; "07.30" → "7.30 Pagi"; null bila jam tidak dikenali. */
export function spokenTime(time: string): string | null {
  const m = /^(\d{1,2})[.:](\d{2})$/.exec(time.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const part = h === 0 || h >= 19 ? "Malam" : h < 11 ? "Pagi" : h < 15 ? "Siang" : "Sore";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${min ? `.${String(min).padStart(2, "0")}` : ""} ${part}`;
}

/** "14.00" + "WITA" → "14.00 WITA (2 Siang)". */
export function timeText(s: Pick<WartaService, "time" | "zone" | "spoken">): string {
  const time = s.time.trim().replace(":", ".");
  if (!time) return "";
  const spoken = s.spoken ? spokenTime(time) : null;
  return [time, s.zone.trim(), spoken ? `(${spoken})` : ""].filter(Boolean).join(" ");
}

// ---------- Rupiah ----------

/** "1.250.000", "Rp 1250000" → 1250000; "500000+490000" → 990000 (2 kali). */
export function parseMoney(input: string): { value: number; count: number } | null {
  const parts = input
    .split("+")
    .map((p) => p.replace(/rp/gi, "").replace(/[\s.,]/g, ""))
    .filter((p) => p !== "");
  if (parts.length === 0 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return { value: parts.reduce((a, p) => a + Number(p), 0), count: parts.length };
}

export function rupiah(n: number): string {
  return `Rp ${Math.round(n).toLocaleString("id-ID").replace(/,/g, ".")}`;
}

/** Nilai Rupiah sebuah sel (angka polos), atau null bila kosong/tidak sah. */
export function moneyOf(cell: WartaCell | undefined): number | null {
  if (!cell || !cell.v.trim()) return null;
  return parseMoney(cell.v)?.value ?? null;
}

/**
 * Isian sel Rupiah diketik: "1.250.000" atau "500000+490000".
 * Penjumlahan disimpan sebagai angka, dan jumlah suku menjadi tanda kali.
 */
export function enterMoney(input: string, prev?: WartaCell): WartaCell {
  const trimmed = input.trim();
  if (!trimmed) return { v: "" };
  const parsed = parseMoney(trimmed);
  if (!parsed) return { v: trimmed, x: prev?.x };
  const x = parsed.count > 1 ? parsed.count : prev?.x;
  return x && x > 1 ? { v: String(parsed.value), x } : { v: String(parsed.value) };
}

export function familyNames(cell: WartaCell | undefined): string[] {
  return (cell?.v ?? "")
    .split("\n")
    .map((n) => n.trim())
    .filter(Boolean);
}

// ---------- Kerangka awal ----------

let seq = 0;
export function wartaId(): string {
  seq += 1;
  return `w${Date.now().toString(36)}${seq.toString(36)}`;
}

// ---------- Logo per kata kunci (Pengaturan → Logo Warta) ----------

let keywordLogos: { keyword: string; path: string }[] = [];

/** Logo per kata kunci, mis. { keyword: "WKI", path }: ibadah "IBADAH WKI" memakai logo WKI. */
export function setWartaKeywordLogos(list: { keyword: string; path: string }[]): void {
  // Kata kunci terpanjang dulu: "PEMUDA WILAYAH" mengalahkan "PEMUDA".
  keywordLogos = list
    .map((l) => ({ keyword: l.keyword.trim().toUpperCase(), path: l.path }))
    .filter((l) => l.keyword && l.path)
    .sort((a, b) => b.keyword.length - a.keyword.length);
}

function hasWord(text: string, word: string): boolean {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Z0-9])${esc}($|[^A-Z0-9])`).test(text);
}

/** Logo otomatis untuk nama ibadah berdasarkan kata kunci, atau null. */
export function keywordLogo(name: string): { keyword: string; path: string } | null {
  const text = name.trim().toUpperCase();
  if (!text) return null;
  return keywordLogos.find((l) => hasWord(text, l.keyword)) ?? null;
}

export function newService(name = "", date = ""): WartaService {
  return {
    id: wartaId(),
    name,
    date,
    time: "",
    zone: "WITA",
    spoken: true,
    placeMode: "single",
    place: "",
    rows: [],
    note: "",
    logo: null,
  };
}

export const COLUMN_TYPES: { id: WartaColumnType; name: string }[] = [
  { id: "text", name: "Teks" },
  { id: "number", name: "Nomor" },
  { id: "money", name: "Rupiah" },
  { id: "families", name: "Keluarga" },
];

export function blankRow(columns: WartaColumn[], index: number): WartaCell[] {
  return columns.map((c, i) => ({ v: i === 0 && c.type === "number" ? String(index + 1) : "" }));
}

export function kolomTable(count: number): WartaTable {
  const columns: WartaColumn[] = [
    { title: "KOLOM", type: "number" },
    { title: "TEMPAT IBADAH", type: "families" },
  ];
  return { title: "INFORMASI IBADAH KOLOM", columns, rows: Array.from({ length: count }, (_, i) => blankRow(columns, i)), total: false, join: "stack", footnote: true };
}

export function offeringTable(count: number): WartaTable {
  const columns: WartaColumn[] = [
    { title: "KLM", type: "number" },
    { title: "PERSEMBAHAN", type: "money" },
    { title: "DIAKONIA", type: "money" },
  ];
  return { title: "PERSEMBAHAN IBADAH KOLOM", columns, rows: Array.from({ length: count }, (_, i) => blankRow(columns, i)), total: true, join: "stack", footnote: true };
}

export function serviceOfferingTable(): WartaTable {
  const columns: WartaColumn[] = [
    { title: "IBADAH", type: "text" },
    { title: "PERSEMBAHAN", type: "money" },
  ];
  return {
    title: "PERSEMBAHAN IBADAH",
    columns,
    rows: [[{ v: "Ibadah Minggu" }, { v: "" }]],
    total: true,
    join: "stack",
    footnote: true,
  };
}

export function customTable(): WartaTable {
  const columns: WartaColumn[] = [
    { title: "NO", type: "number" },
    { title: "KETERANGAN", type: "text" },
  ];
  return { title: "JUDUL TABEL", columns, rows: [blankRow(columns, 0), blankRow(columns, 1), blankRow(columns, 2)], total: false, join: "stack", footnote: true };
}

export type WartaStart = "full" | "services" | "offering" | "announce" | "empty";

export function newWarta(start: WartaStart, opts: { date: string; columns: number; church: string; theme: WartaTheme }): WartaDoc {
  const n = Math.max(1, Math.min(99, Math.round(opts.columns) || 1));
  const cover: WartaSection = { id: wartaId(), kind: "cover", show: true, label: "Sampul", title: "WARTA JEMAAT", church: opts.church };
  const services: WartaSection = {
    id: wartaId(),
    kind: "services",
    show: true,
    label: "Ibadah & Kegiatan",
    services: [newService("IBADAH WKI"), newService("IBADAH PEMUDA"), newService("IBADAH REMAJA")],
  };
  const kolom: WartaSection = { id: wartaId(), kind: "table", show: true, label: "Ibadah Kolom", table: kolomTable(n) };
  const pk: WartaSection = { id: wartaId(), kind: "table", show: true, label: "Persembahan Kolom", table: offeringTable(n) };
  const pi: WartaSection = { id: wartaId(), kind: "table", show: true, label: "Persembahan Ibadah", table: serviceOfferingTable() };
  const ann: WartaSection = { id: wartaId(), kind: "announce", show: true, label: "Pengumuman", title: "PENGUMUMAN", text: "" };
  const sections: Record<WartaStart, WartaSection[]> = {
    full: [cover, services, kolom, pk, pi, ann],
    services: [cover, services, kolom],
    offering: [cover, pk, pi],
    announce: [cover, ann],
    empty: [cover],
  };
  return { v: 1, theme: opts.theme, date: opts.date, rowsPerSlide: 0, sections: sections[start] };
}

/** Salinan warta lama untuk minggu berikutnya: struktur sama, tanggal +7 hari, angka dikosongkan. */
export function copyForNextWeek(doc: WartaDoc, date: string): WartaDoc {
  const shift = (d: string) => (d ? addDays(d, daysBetween(doc.date, date)) : d);
  return {
    ...doc,
    date,
    sections: doc.sections.map((s): WartaSection => {
      if (s.kind === "services") return { ...s, id: wartaId(), services: s.services.map((v) => ({ ...v, id: wartaId(), date: shift(v.date) })) };
      if (s.kind === "table")
        return {
          ...s,
          id: wartaId(),
          table: { ...s.table, rows: s.table.rows.map((r) => r.map((c, i) => (s.table.columns[i]?.type === "money" ? { v: "" } : { ...c }))) },
        };
      return { ...s, id: wartaId() };
    }),
  };
}

function daysBetween(a: string, b: string): number {
  const da = parseIso(a);
  const db = parseIso(b);
  if (!da || !db) return 7;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

// ---------- Baca / tulis ----------

export function parseWarta(body: string): WartaDoc | null {
  try {
    const doc = JSON.parse(body) as WartaDoc;
    if (!doc || doc.v !== 1 || !Array.isArray(doc.sections)) return null;
    return {
      ...doc,
      theme: WARTA_THEMES.some((t) => t.id === doc.theme) ? doc.theme : "hijau",
      rowsPerSlide: Number(doc.rowsPerSlide) || 0,
    };
  } catch {
    return null;
  }
}

export function serializeWarta(doc: WartaDoc): string {
  return JSON.stringify(doc);
}

// ---------- Slide ----------

let wartaLogo: string | null = null;

/** Path gambar logo gereja (pengaturan) untuk sampul dan slide ibadah. */
export function setWartaLogo(path: string | null): void {
  wartaLogo = path;
}

function cellText(cell: WartaCell | undefined, col: WartaColumn, join: WartaJoin): WartaTableCell {
  if (col.type === "money") {
    const n = moneyOf(cell);
    const text = n == null ? (cell?.v.trim() ? cell.v.trim() : "–") : rupiah(n);
    return cell?.x && cell.x > 1 ? { lines: [text], x: cell.x } : { lines: [text] };
  }
  if (col.type === "families") {
    const names = familyNames(cell);
    if (names.length === 0) return { lines: ["–"] };
    if (join === "stack") return { lines: names };
    return { lines: [names.join(join === "slash" ? " / " : " & ")] };
  }
  return { lines: (cell?.v ?? "").split("\n").map((l) => l.trim()).filter(Boolean) };
}

/** Tinggi baris dalam "baris teks", untuk memecah tabel ke beberapa slide. */
function rowWeight(row: WartaTableCell[]): number {
  return Math.max(1, ...row.map((c) => c.lines.reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 58)), 0)));
}

/** Baris (teks) yang muat di satu slide tabel, tanpa kepala dan total. */
export const TABLE_CAPACITY = 9;

export function tablePages(table: WartaTable, theme: WartaTheme, rowsPerSlide: number): WartaPage[] {
  const cols = table.columns;
  const rows = table.rows
    // Baris yang hanya berisi nomor urut (belum diisi) tidak ditampilkan.
    .filter((r) => r.some((c, i) => c.v.trim() && !(i === 0 && cols[0]?.type === "number")))
    .map((r) => cols.map((c, i) => cellText(r[i], c, table.join)));
  const head = cols.map((c) => c.title);
  const align = cols.map((c): "c" | "l" | "r" => (c.type === "money" ? "r" : c.type === "number" ? "c" : "l"));
  const moneyCols = cols.map((c) => c.type === "money");
  const total =
    table.total && moneyCols.some(Boolean)
      ? cols.map((c, i) =>
          i === 0 ? "TOTAL" : c.type === "money" ? rupiah(table.rows.reduce((a, r) => a + (moneyOf(r[i]) ?? 0), 0)) : "",
        )
      : null;
  const marks = [...new Set(table.rows.flatMap((r) => r.map((c) => c.x ?? 0)).filter((x) => x > 1))].sort((a, b) => a - b);
  const footnote = table.footnote && marks.length ? marks.map((x) => `(${x}x) = gabungan ${x} kali ibadah`).join(" · ") : null;

  // Pecah per kapasitas; slide terakhir menyisakan tempat untuk baris total.
  const groups: WartaTableCell[][][] = [];
  let cur: WartaTableCell[][] = [];
  let used = 0;
  rows.forEach((row) => {
    const w = rowWeight(row);
    const full = rowsPerSlide > 0 ? cur.length >= rowsPerSlide : used + w > TABLE_CAPACITY;
    if (cur.length && full) {
      groups.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(row);
    used += w;
  });
  if (cur.length || groups.length === 0) groups.push(cur);
  // Total di slide terakhir: bila tidak muat, pindahkan baris terakhir ke slide baru.
  if (total && rowsPerSlide === 0) {
    const last = groups[groups.length - 1];
    const w = last.reduce((a, r) => a + rowWeight(r), 0);
    if (w + 1 > TABLE_CAPACITY && last.length > 1) groups.push([last.pop()!]);
  }
  const markCols = cols.map((_, ci) => rows.some((r) => (r[ci]?.x ?? 0) > 1));
  return groups.map((g, i) => {
    const weight = g.reduce((a, r) => a + rowWeight(r), 0) + (total && i === groups.length - 1 ? 1 : 0);
    return {
      k: "table",
      theme,
      title: table.title.trim() || " ",
      head,
      align,
      marks: markCols,
      rows: g,
      total: i === groups.length - 1 ? total : null,
      page: groups.length > 1 ? `${i + 1}/${groups.length}` : "",
      footnote: i === groups.length - 1 ? footnote : null,
      shrink: Math.min(1, (TABLE_CAPACITY + 1) / Math.max(weight, 1)),
    };
  });
}

export function servicePage(s: WartaService, theme: WartaTheme): WartaPage {
  const lines =
    s.placeMode === "rows"
      ? s.rows.filter((r) => r.label.trim() || r.value.trim()).map((r) => ({ label: r.label.trim(), value: r.value.trim() }))
      : s.place.trim()
        ? [{ label: "Tempat", value: s.place.trim() }]
        : [];
  return {
    k: "service",
    theme,
    logo: s.logo || keywordLogo(s.name)?.path || wartaLogo,
    name: s.name.trim() || "IBADAH",
    date: s.date ? longDate(s.date) : "",
    tile: s.date ? dateTile(s.date) : null,
    time: timeText(s),
    lines,
    stacked: s.placeMode !== "rows" && lines.length > 0,
    note: s.note.trim(),
  };
}

export interface WartaSlidePlan {
  sectionId: string;
  /** Id ibadah (bagian jadwal) — dipakai editor untuk menandai slide yang sedang diisi. */
  serviceId?: string;
  label: string;
  page: WartaPage;
}

export function wartaPlan(doc: WartaDoc): WartaSlidePlan[] {
  const out: WartaSlidePlan[] = [];
  for (const s of doc.sections) {
    if (!s.show) continue;
    if (s.kind === "cover") {
      out.push({
        sectionId: s.id,
        label: s.label || "Sampul",
        page: { k: "cover", theme: doc.theme, logo: s.logo || wartaLogo, title: s.title.trim() || "WARTA JEMAAT", date: longDate(doc.date), church: s.church.trim() },
      });
    } else if (s.kind === "services") {
      s.services.forEach((v) => out.push({ sectionId: s.id, serviceId: v.id, label: v.name.trim() || s.label, page: servicePage(v, doc.theme) }));
    } else if (s.kind === "table") {
      const pages = tablePages(s.table, doc.theme, doc.rowsPerSlide);
      pages.forEach((p, i) => out.push({ sectionId: s.id, label: `${s.label}${pages.length > 1 ? ` (${i + 1}/${pages.length})` : ""}`, page: p }));
    } else if (s.kind === "announce") {
      const lines = s.text.split("\n").map((l) => l.trim()).filter(Boolean);
      // Pengumuman panjang dipecah per 6 poin.
      const chunks: string[][] = [];
      for (let i = 0; i < Math.max(lines.length, 1); i += 6) chunks.push(lines.slice(i, i + 6));
      chunks.forEach((c, i) =>
        out.push({
          sectionId: s.id,
          label: `${s.label}${chunks.length > 1 ? ` (${i + 1}/${chunks.length})` : ""}`,
          page: { k: "announce", theme: doc.theme, logo: wartaLogo, title: s.title.trim() || "PENGUMUMAN", lines: c },
        }),
      );
    }
  }
  return out;
}

/** Slide deck butir warta (layout "warta"; teks = halaman JSON). */
export function wartaSlides(body: string): Slide[] {
  const doc = parseWarta(body);
  if (!doc) return [];
  return wartaPlan(doc).map((p, index) => ({
    index,
    sectionKey: `warta:${p.sectionId}`,
    label: p.label,
    text: JSON.stringify(p.page),
    layout: "warta",
  }));
}

export function parsePage(text: string | null | undefined): WartaPage | null {
  if (!text || text[0] !== "{") return null;
  try {
    const p = JSON.parse(text) as WartaPage;
    return p && typeof p.k === "string" ? p : null;
  } catch {
    return null;
  }
}

/** Teks polos halaman warta (layar panggung). */
export function pagePlainText(text: string): string {
  const p = parsePage(text);
  if (!p) return text;
  if (p.k === "cover") return [p.title, p.date, p.church].filter(Boolean).join("\n");
  if (p.k === "service") return [p.name, p.date, p.time, ...p.lines.map((l) => `${l.label}: ${l.value}`), p.note].filter(Boolean).join("\n");
  if (p.k === "announce") return [p.title, ...p.lines].join("\n");
  return [p.title, ...p.rows.map((r) => r.map((c) => c.lines.join(" / ") + (c.x ? ` (${c.x}x)` : "")).join(" · "))].join("\n");
}

// ---------- Isian kosong ----------

export function emptyFields(doc: WartaDoc): string[] {
  const out: string[] = [];
  for (const s of doc.sections) {
    if (!s.show) continue;
    if (s.kind === "services") {
      for (const v of s.services) {
        const name = v.name.trim() || "Ibadah";
        if (!v.name.trim()) out.push("Nama ibadah");
        if (!v.date) out.push(`${name}: tanggal`);
        if (!v.time.trim()) out.push(`${name}: jam`);
        if (v.placeMode === "single" ? !v.place.trim() : v.rows.length === 0 || v.rows.some((r) => !r.value.trim()))
          out.push(`${name}: tempat`);
      }
    } else if (s.kind === "table") {
      s.table.rows.forEach((r, ri) => {
        const rowName = r[0]?.v.trim() || String(ri + 1);
        s.table.columns.forEach((c, ci) => {
          if (ci > 0 && (c.type === "money" || c.type === "families") && !r[ci]?.v.trim())
            out.push(`${s.label} ${rowName}: ${c.title.toLowerCase()}`);
        });
      });
    }
  }
  return out;
}

// ---------- Nama ibadah yang pernah diketik ----------

const NAMES_KEY = "presenter.wartaNames";
export const LAST_WARTA_KEY = "presenter.lastWarta";

export function knownServiceNames(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function rememberWarta(doc: WartaDoc): void {
  try {
    const names = doc.sections.flatMap((s) => (s.kind === "services" ? s.services.map((v) => v.name.trim()) : [])).filter(Boolean);
    const all = [...new Set([...names, ...knownServiceNames()])].slice(0, 40);
    localStorage.setItem(NAMES_KEY, JSON.stringify(all));
    localStorage.setItem(LAST_WARTA_KEY, serializeWarta(doc));
  } catch {
    // Penyimpanan lokal penuh/tidak tersedia: tidak mengganggu warta.
  }
}

export function lastWarta(): WartaDoc | null {
  try {
    return parseWarta(localStorage.getItem(LAST_WARTA_KEY) ?? "");
  } catch {
    return null;
  }
}

/** Tempel dari Excel/Spreadsheet: baris dipisah enter, kolom dipisah tab. */
export function parsePastedGrid(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .filter((l, i, a) => l.trim() !== "" || i < a.length - 1)
    .map((l) => l.split("\t").map((c) => c.trim().replace(/^"(.*)"$/s, "$1")));
}
