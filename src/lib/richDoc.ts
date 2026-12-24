// Model dokumen editor teks berformat: daftar baris, tiap baris berisi huruf
// bergaya. Editor menampilkan model ini tanpa penanda (**, *, __, …); yang
// disimpan tetap teks berpenanda dari richText.ts. Posisi memakai offset teks
// polos (baris disambung "\n"), sama dengan yang dilihat pengguna.

import { applyCommand, expandToWord, prefixLength, type FormatCommand } from "./formatEdit";
import { parseChars, serializeChars, TOGGLES, type InlineStyle, type ToggleKey } from "./richText";

export interface RichChar {
  ch: string;
  style: InlineStyle;
}

export type RichLine = RichChar[];

export function docFromMarkup(markup: string): RichLine[] {
  return markup
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => parseChars(line).map(({ ch, style }) => ({ ch, style })));
}

export function lineText(line: RichLine): string {
  return line.map((c) => c.ch).join("");
}

export function plainOf(doc: RichLine[]): string {
  return doc.map(lineText).join("\n");
}

/** Teks berpenanda dari model. Penanda P:/J:, "# " dan [V1] tidak pernah diberi format. */
export function markupFromDoc(doc: RichLine[]): string {
  return doc
    .map((line) => {
      const skip = prefixLength(lineText(line));
      const chars = skip < 0 ? line.map((c) => ({ ...c, style: {} })) : line.map((c, i) => (i < skip ? { ...c, style: {} } : c));
      return serializeChars(chars).text;
    })
    .join("\n");
}

/** Baris dan kolom dari offset teks polos. */
export function locate(doc: RichLine[], pos: number): { line: number; col: number } {
  let rest = Math.max(0, pos);
  for (let i = 0; i < doc.length; i++) {
    if (rest <= doc[i].length) return { line: i, col: rest };
    rest -= doc[i].length + 1;
  }
  const last = doc.length - 1;
  return { line: last, col: doc[last].length };
}

export function offsetOf(doc: RichLine[], line: number, col: number): number {
  let pos = 0;
  for (let i = 0; i < line && i < doc.length; i++) pos += doc[i].length + 1;
  return pos + col;
}

function sameStyle(a: InlineStyle, b: InlineStyle): boolean {
  return TOGGLES.every(([, k]) => !!a[k] === !!b[k]) && (a.color ?? null) === (b.color ?? null);
}

/** Gaya huruf yang diketik di posisi ini: melanjutkan huruf sebelumnya di baris yang sama. */
export function styleAt(doc: RichLine[], pos: number): InlineStyle {
  const { line, col } = locate(doc, pos);
  const chars = doc[line];
  const before = chars[col - 1];
  if (before) return before.style;
  return chars[col]?.style ?? {};
}

/**
 * Mengganti rentang [start, end) dengan `text` ("\n" = baris baru). Huruf
 * baru memakai `style` atau melanjutkan gaya di posisi itu.
 */
export function replaceRange(
  doc: RichLine[],
  start: number,
  end: number,
  text: string,
  style?: InlineStyle,
): { doc: RichLine[]; caret: number } {
  if (start > end) [start, end] = [end, start];
  const a = locate(doc, start);
  const b = locate(doc, end);
  const inherit = style ?? (start === end ? styleAt(doc, start) : (doc[a.line][a.col]?.style ?? styleAt(doc, start)));
  const head = doc[a.line].slice(0, a.col);
  const tail = doc[b.line].slice(b.col);
  const pieces = text.replace(/\r\n?/g, "\n").split("\n");
  const added = pieces.map((p) => p.split("").map((ch) => ({ ch, style: inherit })));
  const lines: RichLine[] = added.map((chars, i) => [...(i === 0 ? head : []), ...chars, ...(i === added.length - 1 ? tail : [])]);
  const out = [...doc.slice(0, a.line), ...lines, ...doc.slice(b.line + 1)];
  return { doc: out, caret: start + text.replace(/\r\n?/g, "\n").length };
}

/** Indeks huruf yang diformat per baris, tanpa awalan P:/J:/#/[V1] dan spasi di tepi. */
function selectedChars(doc: RichLine[], start: number, end: number): { line: number; cols: number[] }[] {
  const out: { line: number; cols: number[] }[] = [];
  const a = locate(doc, start);
  const b = locate(doc, end);
  for (let li = a.line; li <= b.line; li++) {
    const chars = doc[li];
    const skip = prefixLength(lineText(chars));
    if (skip < 0) continue;
    const from = Math.max(li === a.line ? a.col : 0, skip);
    const to = li === b.line ? b.col : chars.length;
    const cols: number[] = [];
    for (let c = from; c < to; c++) cols.push(c);
    while (cols.length && /\s/.test(chars[cols[0]].ch)) cols.shift();
    while (cols.length && /\s/.test(chars[cols[cols.length - 1]].ch)) cols.pop();
    if (cols.length) out.push({ line: li, cols });
  }
  return out;
}

/** Rentang yang diformat: pilihan, atau kata di kursor bila tidak ada pilihan. */
export function formatTarget(doc: RichLine[], start: number, end: number): [number, number] {
  if (start > end) [start, end] = [end, start];
  if (start !== end) return [start, end];
  return expandToWord(plainOf(doc), start);
}

/**
 * Menerapkan perintah format pada [start, end). Hasil null bila tidak ada
 * huruf yang bisa diformat (mis. kursor di baris kosong).
 */
export function formatDoc(doc: RichLine[], start: number, end: number, command: FormatCommand): RichLine[] | null {
  const [from, to] = formatTarget(doc, start, end);
  if (from === to) return null;
  const parts = selectedChars(doc, from, to);
  if (!parts.length) return null;
  const letters = parts.flatMap((p) => p.cols.map((c) => doc[p.line][c])).filter((c) => !/\s/.test(c.ch));
  let turnOn = true;
  if (command.kind === "toggle") turnOn = !letters.every((c) => c.style[command.key]);
  if (command.kind === "case") turnOn = !letters.every((c) => c.ch === c.ch.toLocaleUpperCase("id"));
  const out = doc.map((line) => line.slice());
  for (const part of parts) for (const col of part.cols) applyCommand(out[part.line], col, command, turnOn);
  return out;
}

/** Gaya yang aktif untuk tombol toolbar: dimiliki semua huruf terpilih (atau huruf di kursor). */
export function activeStyle(doc: RichLine[], start: number, end: number): InlineStyle {
  if (start > end) [start, end] = [end, start];
  if (start === end) return styleAt(doc, start);
  const parts = selectedChars(doc, start, end);
  const letters = parts.flatMap((p) => p.cols.map((c) => doc[p.line][c])).filter((c) => !/\s/.test(c.ch));
  if (!letters.length) return {};
  const style: InlineStyle = {};
  for (const [, key] of TOGGLES) if (letters.every((c) => c.style[key])) style[key as ToggleKey] = true;
  const color = letters[0].style.color;
  if (color && letters.every((c) => c.style.color === color)) style.color = color;
  return style;
}

export function docsEqual(a: RichLine[], b: RichLine[]): boolean {
  return a.length === b.length && a.every((line, i) => line.length === b[i].length && line.every((c, j) => c.ch === b[i][j].ch && sameStyle(c.style, b[i][j].style)));
}

/**
 * Isi baris jarak (Shift+Enter): baris yang tampak kosong tetapi bukan pemisah
 * slide. Spasi lebar-nol tidak dibuang trim(), jadi parseSections menganggapnya
 * baris biasa dan slide tidak terpecah; di layar ia memakan tinggi satu baris.
 */
export const SPACER = "\u200b";

/** Baris kosong sungguhan (pemisah slide), bukan baris jarak. */
function isBlank(line: RichLine): boolean {
  return line.every((c) => c.ch !== SPACER && /\s/.test(c.ch));
}

/**
 * Shift+Enter: baris baru di dalam slide yang sama. Baris yang tertinggal kosong
 * dan baris kursor yang kosong diisi baris jarak, sehingga Shift+Enter berulang
 * terus mendorong teks ke bawah tanpa membuat slide baru.
 */
export function softBreak(doc: RichLine[], start: number, end: number): { doc: RichLine[]; caret: number } {
  const r = replaceRange(doc, start, end, "\n", {});
  const out = r.doc.map((line) => line.slice());
  let caret = r.caret;
  const { line } = locate(out, caret);
  if (line > 0 && isBlank(out[line - 1])) {
    out[line - 1] = [{ ch: SPACER, style: {} }];
    caret = offsetOf(out, line, 0);
  }
  // Kursor tetap di depan penanda; begitu diketik, penanda dibuang tidySpacers().
  if (isBlank(out[line])) out[line] = [{ ch: SPACER, style: {} }, ...out[line]];
  return { doc: out, caret };
}

/** Membuang penanda baris jarak dari baris yang sudah berisi teks, dengan posisi pilihan disesuaikan. */
export function tidySpacers(doc: RichLine[], start: number, end: number): { doc: RichLine[]; start: number; end: number } {
  let pos = 0;
  let a = start;
  let b = end;
  let changed = false;
  const out = doc.map((line) => {
    const hasText = line.some((c) => c.ch !== SPACER && !/\s/.test(c.ch));
    const spacers = line.filter((c) => c.ch === SPACER).length;
    // Baris jarak cukup satu penanda; baris berisi teks tidak butuh penanda.
    const keep = hasText ? 0 : Math.min(spacers, 1);
    if (spacers === keep) {
      pos += line.length + 1;
      return line;
    }
    changed = true;
    const next: RichLine = [];
    let kept = 0;
    line.forEach((c, i) => {
      if (c.ch === SPACER && kept++ >= keep) {
        const at = pos + i;
        if (start > at) a--;
        if (end > at) b--;
        return;
      }
      next.push(c);
    });
    pos += line.length + 1;
    return next;
  });
  return changed ? { doc: out, start: a, end: b } : { doc, start, end };
}
