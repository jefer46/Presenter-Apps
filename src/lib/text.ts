// Pemecah teks panjang (ayat, liturgi) menjadi beberapa slide yang tetap terbaca.

/** Panjang ideal satu slide prosa, dalam karakter. */
export const PROSE_SLIDE_CHARS = 240;

/**
 * Memecah teks di batas kalimat atau klausa agar tiap bagian <= `max` karakter.
 * Kata tidak pernah dipotong; satu kalimat yang sangat panjang dipecah di koma
 * atau, bila terpaksa, di spasi.
 */
export function splitLongText(text: string, max = PROSE_SLIDE_CHARS): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean ? [clean] : [];

  // Jumlah bagian minimum, lalu target panjang yang merata.
  const parts = Math.ceil(clean.length / max);
  const target = clean.length / parts;
  const chunks: string[] = [];
  let rest = clean;

  while (rest.length > max) {
    const cut = findCut(rest, target, max);
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function findCut(text: string, target: number, max: number): number {
  const window = text.slice(0, max + 1);
  const candidates = [/[.!?;:]["”’)]?\s/g, /,\s/g, /\s/g];
  for (const pattern of candidates) {
    let best = -1;
    for (const m of window.matchAll(pattern)) {
      const pos = (m.index ?? 0) + m[0].length;
      // Bagian terlalu pendek terlihat janggal; minimal 40% target.
      if (pos < target * 0.4) continue;
      if (best === -1 || Math.abs(pos - target) < Math.abs(best - target)) best = pos;
    }
    if (best > 0) return best;
  }
  return max;
}
