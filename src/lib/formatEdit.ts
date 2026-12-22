// Perintah format untuk kolom teks slide/lagu/liturgi: menebalkan, memiringkan,
// memberi warna, dst. pada teks yang dipilih. Bekerja pada penanda richText.ts,
// per baris, dan tidak pernah menyentuh penanda P:/J:, "# " judul, atau [V1].

import { parseChars, serializeChars, type InlineStyle, type StyledChar, type ToggleKey } from "./richText";
import { splitRole } from "./roles";

export interface TextEdit {
  text: string;
  start: number;
  end: number;
}

export type FormatCommand =
  | { kind: "toggle"; key: ToggleKey }
  | { kind: "color"; color: string | null }
  | { kind: "clear" }
  | { kind: "case" };

const SECTION_TAG = /^\s*\[[^\]]*\]\s*$/;

/** Panjang awalan baris yang tidak boleh diberi format; -1 = baris dilewati. */
export function prefixLength(line: string): number {
  if (SECTION_TAG.test(line)) return -1;
  if (line.startsWith("# ")) return 2;
  const role = splitRole(line);
  return role ? line.length - role.text.length : 0;
}

/** Tanpa pilihan: pakai kata di posisi kursor. */
export function expandToWord(text: string, at: number): [number, number] {
  let start = at;
  let end = at;
  while (start > 0 && !/\s/.test(text[start - 1])) start--;
  while (end < text.length && !/\s/.test(text[end])) end++;
  return [start, end];
}

interface LinePart {
  /** Awal baris di teks. */
  offset: number;
  prefix: string;
  chars: StyledChar[];
  /** Indeks karakter terpilih (di `chars`). */
  selected: number[];
}

export function applyCommand(chars: { ch: string; style: InlineStyle }[], index: number, command: FormatCommand, turnOn: boolean): void {
  const c = chars[index];
  const style: InlineStyle = { ...c.style };
  switch (command.kind) {
    case "toggle":
      if (turnOn) style[command.key] = true;
      else delete style[command.key];
      break;
    case "color":
      if (command.color) style.color = command.color.toLowerCase();
      else delete style.color;
      break;
    case "clear":
      chars[index] = { ...c, style: {} };
      return;
    case "case":
      chars[index] = { ...c, ch: turnOn ? c.ch.toLocaleUpperCase("id") : c.ch.toLocaleLowerCase("id") };
      return;
  }
  chars[index] = { ...c, style };
}

/**
 * Menerapkan perintah format pada pilihan [start, end). Hasil null bila tidak
 * ada huruf yang bisa diformat (mis. kursor di baris kosong).
 */
export function formatSelection(text: string, start: number, end: number, command: FormatCommand): TextEdit | null {
  if (start > end) [start, end] = [end, start];
  if (start === end) [start, end] = expandToWord(text, start);
  if (start === end) return null;

  const parts: LinePart[] = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const lineEnd = offset + line.length;
    if (lineEnd >= start && offset < end) {
      const skip = prefixLength(line);
      if (skip >= 0) {
        const prefix = line.slice(0, skip);
        const chars = parseChars(line.slice(skip));
        const from = start - offset - skip;
        const to = end - offset - skip;
        const selected: number[] = [];
        chars.forEach((c, i) => {
          if (c.raw >= from && c.raw < to) selected.push(i);
        });
        // Spasi di tepi pilihan tidak ikut diformat.
        while (selected.length && /\s/.test(chars[selected[0]].ch)) selected.shift();
        while (selected.length && /\s/.test(chars[selected[selected.length - 1]].ch)) selected.pop();
        if (selected.length) parts.push({ offset, prefix, chars, selected });
      }
    }
    offset = lineEnd + 1;
  }
  if (!parts.length) return null;

  // Tebal dll.: dimatikan bila semua huruf terpilih sudah memakainya; huruf
  // besar/kecil: jadi huruf besar kecuali semuanya sudah huruf besar.
  const letters = parts.flatMap((p) => p.selected.map((i) => p.chars[i])).filter((c) => !/\s/.test(c.ch));
  let turnOn = true;
  if (command.kind === "toggle") turnOn = !letters.every((c) => c.style[command.key]);
  if (command.kind === "case") turnOn = !letters.every((c) => c.ch === c.ch.toLocaleUpperCase("id"));

  const lines = text.split("\n");
  let newStart = -1;
  let newEnd = -1;
  let lineStart = 0;
  let partIndex = 0;
  const out: string[] = [];
  for (let li = 0; li < lines.length; li++) {
    const part = parts[partIndex];
    const originalOffset = lines.slice(0, li).reduce((n, l) => n + l.length + 1, 0);
    if (!part || part.offset !== originalOffset) {
      out.push(lines[li]);
      lineStart += lines[li].length + 1;
      continue;
    }
    partIndex++;
    for (const i of part.selected) applyCommand(part.chars, i, command, turnOn);
    const { text: body, pos } = serializeChars(part.chars);
    const line = part.prefix + body;
    const first = part.selected[0];
    const last = part.selected[part.selected.length - 1];
    if (newStart < 0) newStart = lineStart + part.prefix.length + pos[first];
    // Akhir pilihan: tepat setelah huruf terakhir (sebelum penanda penutupnya).
    newEnd = lineStart + part.prefix.length + closingEnd(body, pos, last);
    out.push(line);
    lineStart += line.length + 1;
  }
  return { text: out.join("\n"), start: newStart, end: newEnd };
}

/** Letak tepat setelah karakter ke-`last` (termasuk tanda escape-nya). */
function closingEnd(body: string, pos: number[], last: number): number {
  const at = pos[last];
  return body[at] === "\\" ? at + 2 : at + 1;
}
