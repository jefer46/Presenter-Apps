// Pencarian lirik di internet lewat LRCLIB (lrclib.net): basis data lirik
// terbuka, gratis, tanpa kunci API. Pencarian bawaannya hanya mencocokkan
// judul/penyanyi, jadi di sini kata kunci dicoba dalam beberapa bentuk lalu
// hasilnya diurutkan ulang: kecocokan judul, penyanyi, dan potongan lirik.
//
// Lirik bersifat sumbangan komunitas dan bisa berhak cipta: gereja tetap
// bertanggung jawab atas lisensi penayangannya (mis. CCLI).

export const LYRICS_SOURCE = "LRCLIB";
const ENDPOINT = "https://lrclib.net/api/search";
const TIMEOUT_MS = 12_000;

export interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string | null;
  duration?: number | null;
  instrumental?: boolean;
  plainLyrics?: string | null;
}

export interface OnlineSong {
  id: number;
  title: string;
  artist: string;
  album: string | null;
  lyrics: string;
  score: number;
  /** Baris lirik yang paling cocok dengan kata kunci. */
  snippet: string;
  /** Jumlah unggahan dengan lirik yang sama (digabung). */
  copies: number;
}

/** Huruf kecil tanpa tanda baca/diakritik: "S'bab Kau Besar!" → "sbab kau besar". */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function words(text: string): string[] {
  return normalize(text).split(" ").filter(Boolean);
}

/** Bentuk kata kunci yang dicoba ke LRCLIB, dari yang paling mirip ketikan. */
export function searchVariants(query: string): string[] {
  const all = words(query);
  const out = [query.trim()];
  if (all.length > 4) {
    out.push(all.slice(0, 4).join(" "), all.slice(-4).join(" "));
  } else if (all.length >= 3) {
    out.push(all.slice(0, all.length - 1).join(" "));
  }
  // "s'bab" juga dicari sebagai "sebab"/"sbab" tidak perlu: normalize sudah menghapus tanda kutip.
  const normal = all.join(" ");
  if (normal && normal !== query.trim().toLowerCase()) out.push(normal);
  return [...new Set(out.filter((q) => q.length >= 2))].slice(0, 4);
}

function overlap(query: string[], target: Set<string>): number {
  if (query.length === 0) return 0;
  return query.filter((w) => target.has(w)).length / query.length;
}

function bestLine(lyrics: string, query: string[]): string {
  let best = "";
  let bestHits = 0;
  for (const line of lyrics.split("\n")) {
    const set = new Set(words(line));
    const hits = query.filter((w) => set.has(w)).length;
    if (hits > bestHits) {
      best = line.trim();
      bestHits = hits;
    }
  }
  return best || lyrics.split("\n").find((l) => l.trim())?.trim() || "";
}

/** Nilai kecocokan satu hasil dengan kata kunci (semakin besar semakin cocok). */
export function scoreRecord(record: Pick<LrclibRecord, "trackName" | "artistName" | "plainLyrics">, query: string): number {
  const q = normalize(query);
  const qWords = words(query);
  const title = normalize(record.trackName);
  const titleWords = new Set(words(record.trackName));
  const artistWords = new Set(words(record.artistName));
  const lyrics = normalize(record.plainLyrics ?? "");
  const lyricWords = new Set(lyrics.split(" "));

  let score = 0;
  if (title === q) score += 100;
  else if (title.startsWith(q) || title.includes(q)) score += 60;
  else if (q.includes(title) && title.length > 3) score += 45;
  score += overlap(qWords, titleWords) * 40;
  score += overlap(qWords, artistWords) * 15;
  // Kata kunci berupa potongan lirik.
  if (qWords.length >= 3 && lyrics.includes(q)) score += 70;
  score += overlap(qWords, lyricWords) * 25;
  // Versi karaoke/instrumen/remix kurang cocok untuk ibadah.
  if (/\b(karaoke|instrumental|remix|cover|sped up|slowed)\b/.test(title)) score -= 25;
  if (/\blive\b/.test(title)) score -= 3;
  return Math.round(score * 10) / 10;
}

/** Sidik lirik untuk menggabungkan unggahan ganda dengan lirik yang sama. */
function fingerprint(lyrics: string): string {
  return normalize(lyrics).slice(0, 160);
}

export function rankResults(records: LrclibRecord[], query: string, limit = 20): OnlineSong[] {
  const qWords = words(query);
  const byLyrics = new Map<string, OnlineSong>();
  for (const r of records) {
    const lyrics = (r.plainLyrics ?? "").replace(/\r\n?/g, "\n").trim();
    if (r.instrumental || lyrics.length < 20) continue;
    const song: OnlineSong = {
      id: r.id,
      title: r.trackName.trim(),
      artist: r.artistName.trim(),
      album: r.albumName?.trim() || null,
      lyrics,
      score: scoreRecord(r, query),
      snippet: bestLine(lyrics, qWords),
      copies: 1,
    };
    const key = fingerprint(lyrics);
    const existing = byLyrics.get(key);
    if (!existing) byLyrics.set(key, song);
    else byLyrics.set(key, { ...(song.score > existing.score ? song : existing), copies: existing.copies + 1 });
  }
  return [...byLyrics.values()]
    .sort((a, b) => b.score + Math.min(b.copies, 5) - (a.score + Math.min(a.copies, 5)))
    .slice(0, limit);
}

async function fetchVariant(query: string, signal: AbortSignal): Promise<LrclibRecord[]> {
  const url = `${ENDPOINT}?${new URLSearchParams({ q: query })}`;
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  return Array.isArray(data) ? (data as LrclibRecord[]) : [];
}

/** Mencari lirik di internet. Gagal bila tidak ada koneksi sama sekali. */
export async function searchLyricsOnline(query: string, outer?: AbortSignal): Promise<OnlineSong[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  outer?.addEventListener("abort", () => controller.abort());
  try {
    const settled = await Promise.allSettled(searchVariants(query).map((q) => fetchVariant(q, controller.signal)));
    const records = settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    if (records.length === 0) {
      const failure = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failure) throw failure.reason;
    }
    return rankResults(records, query);
  } finally {
    clearTimeout(timer);
  }
}

/** Baris per potongan untuk lirik yang ditulis tanpa baris kosong. */
const CHUNK = 4;

const SECTION_HINT = /^\s*[[(]?\s*(reff?|refrain|chorus|korus|verse|bait|ayat|bridge|intro|outro|pre[- ]?chorus|interlude|ending|coda|tag)\b[^\n]*$/i;

/**
 * Lirik polos → format pustaka: bait [V1], [V2]…; bait yang berulang
 * dijadikan reff [C] (dan [C2]) serta disusun urutan tampilnya.
 */
export function lyricsToSong(plain: string): { lyrics: string; sequence: string | null } {
  let stanzas = plain
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !(SECTION_HINT.test(l) && l.split(/\s+/).length <= 4)),
    )
    .filter((lines) => lines.length > 0);
  // Lirik tanpa baris kosong: potong per 4 baris agar bagian yang berulang terlihat.
  stanzas = stanzas.flatMap((lines) =>
    lines.length > (stanzas.length === 1 ? 8 : 12)
      ? Array.from({ length: Math.ceil(lines.length / CHUNK) }, (_, i) => lines.slice(i * CHUNK, (i + 1) * CHUNK))
      : [lines],
  );
  const texts = stanzas.map((lines) => lines.join("\n"));
  const keys = texts.map(normalize);
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);

  // Bagian yang berulang (selain bagian pembuka) menjadi reff; sisanya bait.
  const labels = new Map<string, string>();
  let verses = 0;
  let choruses = 0;
  const blocks: string[] = [];
  const order: string[] = [];
  texts.forEach((text, i) => {
    const key = keys[i];
    let label = labels.get(key);
    if (!label) {
      const chorus = (counts.get(key) ?? 0) > 1 && i > 0;
      label = chorus ? (++choruses === 1 ? "C" : `C${choruses}`) : `V${++verses}`;
      labels.set(key, label);
      blocks.push(`[${label}]\n${text}`);
    }
    order.push(label);
  });
  const hasRepeat = order.length !== labels.size;
  return { lyrics: blocks.join("\n\n"), sequence: hasRepeat ? order.join(" ") : null };
}
