// Format teks di dalam satu baris slide (tebal, miring, garis bawah, coret,
// stabilo, warna). Ditulis sebagai penanda ringan di teks biasa agar tetap
// tersimpan di database, ikut tersalin, dan mudah disunting tangan:
//
//   **tebal**   *miring*   __garis bawah__   ~~coret~~   ==stabilo==
//   {#e11d48|teks berwarna}      \* = tanda bintang biasa
//
// Format berlaku sampai penutupnya pada baris yang sama; penanda tanpa
// pasangan ditampilkan apa adanya, sehingga lirik lama tidak berubah.

export type ToggleKey = "bold" | "italic" | "underline" | "strike" | "highlight";

export interface InlineStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  highlight?: boolean;
  color?: string;
}

export interface Span {
  text: string;
  style: InlineStyle;
}

/** Penanda, yang terpanjang lebih dulu agar "**" tidak dibaca sebagai dua "*". */
export const TOGGLES: readonly [string, ToggleKey][] = [
  ["**", "bold"],
  ["__", "underline"],
  ["~~", "strike"],
  ["==", "highlight"],
  ["*", "italic"],
];

export const MARKER: Record<ToggleKey, string> = Object.fromEntries(TOGGLES.map(([m, k]) => [k, m])) as Record<ToggleKey, string>;

const COLOR_OPEN = /^\{(#[0-9a-fA-F]{6})\|/;
const ESCAPABLE = "*_~={}|\\";
const SPECIAL = /[*_~={}\\]/;

/** Ada kemungkinan penanda format (cepat; untuk melewati teks biasa). */
export function hasInline(text: string): boolean {
  return SPECIAL.test(text);
}

function sameStyle(a: InlineStyle, b: InlineStyle): boolean {
  return (
    !!a.bold === !!b.bold &&
    !!a.italic === !!b.italic &&
    !!a.underline === !!b.underline &&
    !!a.strike === !!b.strike &&
    !!a.highlight === !!b.highlight &&
    (a.color ?? null) === (b.color ?? null)
  );
}

/** Satu karakter tampil beserta gayanya dan letaknya di teks berpenanda. */
export interface StyledChar {
  ch: string;
  style: InlineStyle;
  /** Indeks karakter ini di baris asli (berpenanda). */
  raw: number;
}

/** Mengurai satu baris menjadi karakter bergaya (per unit UTF-16). */
export function parseChars(line: string): StyledChar[] {
  const chars: StyledChar[] = [];
  const active: Partial<Record<ToggleKey, boolean>> = {};
  const colors: string[] = [];
  let style: InlineStyle = {};
  const restyle = () => {
    style = {};
    for (const [, key] of TOGGLES) if (active[key]) style[key] = true;
    if (colors.length) style.color = colors[colors.length - 1];
  };
  const push = (text: string, raw: number) => {
    for (let k = 0; k < text.length; k++) chars.push({ ch: text[k], style, raw: raw + k });
  };

  let i = 0;
  outer: while (i < line.length) {
    const ch = line[i];
    if (ch === "\\" && i + 1 < line.length && ESCAPABLE.includes(line[i + 1])) {
      push(line[i + 1], i + 1);
      i += 2;
      continue;
    }
    for (const [marker, key] of TOGGLES) {
      if (!line.startsWith(marker, i)) continue;
      const after = i + marker.length;
      // Pembuka harus diikuti huruf (bukan spasi) dan punya penutup di baris ini.
      if (active[key] || (after < line.length && !/\s/.test(line[after]) && line.indexOf(marker, after + 1) !== -1)) {
        active[key] = !active[key];
        restyle();
      } else {
        // Bukan format: tulis apa adanya (seluruh penanda, agar "**" tidak pecah).
        push(marker, i);
      }
      i = after;
      continue outer;
    }
    if (ch === "{") {
      const m = COLOR_OPEN.exec(line.slice(i, i + 9));
      if (m && line.indexOf("}", i + m[0].length) !== -1) {
        colors.push(m[1].toLowerCase());
        restyle();
        i += m[0].length;
        continue;
      }
    }
    if (ch === "}" && colors.length) {
      colors.pop();
      restyle();
      i++;
      continue;
    }
    push(ch, i);
    i++;
  }
  return chars;
}

function toSpans(chars: { ch: string; style: InlineStyle }[]): Span[] {
  const spans: Span[] = [];
  for (const c of chars) {
    const last = spans[spans.length - 1];
    if (last && sameStyle(last.style, c.style)) last.text += c.ch;
    else spans.push({ text: c.ch, style: c.style });
  }
  return spans;
}

/** Mengurai satu baris menjadi potongan teks bergaya. */
export function parseInline(line: string): Span[] {
  if (!hasInline(line)) return line ? [{ text: line, style: {} }] : [];
  return toSpans(parseChars(line));
}

/** Teks tanpa penanda format (untuk menghitung ukuran, panggung, remote). */
export function stripInline(text: string): string {
  if (!hasInline(text)) return text;
  return text
    .split("\n")
    .map((line) =>
      parseInline(line)
        .map((s) => s.text)
        .join(""),
    )
    .join("\n");
}

const ESCAPE = /[*_~={}|\\]/;

/**
 * Menulis karakter bergaya kembali sebagai teks berpenanda. `pos[i]` = letak
 * karakter ke-i di hasil. Penanda dibuka tepat sebelum huruf (bukan spasi)
 * dan semua ditutup di akhir baris.
 */
export function serializeChars(chars: { ch: string; style: InlineStyle }[]): { text: string; pos: number[] } {
  const keys = TOGGLES.map(([, k]) => k);
  let out = "";
  const pos: number[] = [];
  let open: InlineStyle = {};
  const close = (next: InlineStyle) => {
    // Warna berganti: tutup dulu warnanya; penanda lain ditutup bila tidak aktif lagi.
    for (const key of keys) {
      if (open[key] && !next[key]) {
        out += MARKER[key];
        open = { ...open, [key]: false };
      }
    }
    if (open.color && open.color !== next.color) {
      out += "}";
      open = { ...open, color: undefined };
    }
  };
  for (const c of chars) {
    close(c.style);
    if (!/\s/.test(c.ch)) {
      if (c.style.color && open.color !== c.style.color) {
        out += `{${c.style.color}|`;
        open = { ...open, color: c.style.color };
      }
      for (const key of keys) {
        if (c.style[key] && !open[key]) {
          out += MARKER[key];
          open = { ...open, [key]: true };
        }
      }
    }
    pos.push(out.length);
    out += ESCAPE.test(c.ch) ? `\\${c.ch}` : c.ch;
  }
  close({});
  return { text: out, pos };
}

/** Menulis potongan bergaya kembali sebagai teks berpenanda. */
export function serializeInline(spans: Span[]): string {
  const chars: { ch: string; style: InlineStyle }[] = [];
  for (const span of spans) for (const ch of span.text.split("")) chars.push({ ch, style: span.style });
  return serializeChars(chars).text;
}

/**
 * Memecah satu baris berformat dengan `split` (yang bekerja pada teks polos),
 * lalu menulis tiap bagian lengkap dengan penandanya: format yang terpotong
 * di batas pecahan ditutup di bagian pertama dan dibuka lagi di bagian berikutnya.
 */
export function splitInline(text: string, split: (plain: string) => string[]): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!hasInline(normalized)) return split(normalized);
  const chars = parseChars(normalized);
  const plain = chars.map((c) => c.ch).join("");
  let at = 0;
  return split(plain).map((piece) => {
    // Lewati spasi yang dibuang di batas pecahan, lalu ambil bagian ini.
    const found = plain.indexOf(piece, at);
    const start = found === -1 ? at : found;
    at = start + piece.length;
    return serializeChars(chars.slice(start, at)).text;
  });
}
