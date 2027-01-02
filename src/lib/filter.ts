// Pencarian dan favorit untuk daftar tema dan template.

/** Semua kata harus ada, urutannya bebas ("emas natal" = "Natal … emas"). */
export function matchesWords(query: string, ...texts: (string | null | undefined)[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = texts.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

const MAX_FAVORITES = 60;

export function parseFavorites(raw: string | undefined): string[] {
  try {
    const list = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((x): x is string => typeof x === "string" && !!x && x.length <= 80))].slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

/** Menambah (di depan) atau melepas favorit. */
export function toggleFavorite(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, MAX_FAVORITES);
}
