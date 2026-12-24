// Penghubung model dokumen (richDoc.ts) dan DOM editor contentEditable:
// menggambar baris bergaya, membaca DOM kembali menjadi model, dan
// menerjemahkan posisi kursor DOM <-> offset teks polos.

import { prefixLength } from "./formatEdit";
import type { InlineStyle } from "./richText";
import { lineText, SPACER, type RichChar, type RichLine } from "./richDoc";

const SECTION_TAG = /^\s*\[[^\]]*\]\s*$/;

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

function spanFor(doc: Document, text: string, style: InlineStyle): Node {
  const classes = [style.bold && "rt-b", style.italic && "rt-i", style.underline && "rt-u", style.strike && "rt-s", style.highlight && "rt-mark"].filter(
    Boolean,
  ) as string[];
  if (!classes.length && !style.color) return doc.createTextNode(text);
  const span = doc.createElement("span");
  if (classes.length) span.className = classes.join(" ");
  if (style.color) {
    span.style.color = style.color;
    span.dataset.color = style.color;
  }
  span.appendChild(doc.createTextNode(text));
  return span;
}

/** Menggambar ulang seluruh isi editor: satu <div> per baris. */
export function renderDoc(root: HTMLElement, lines: RichLine[]): void {
  const doc = root.ownerDocument;
  const nodes = lines.map((line) => {
    const div = doc.createElement("div");
    div.className = "rte__line";
    const text = lineText(line);
    if (text === SPACER) div.classList.add("rte__line--spacer");
    else if (SECTION_TAG.test(text)) div.classList.add("rte__line--tag");
    else if (text.startsWith("# ")) div.classList.add("rte__line--heading");
    else if (prefixLength(text) > 0) div.classList.add("rte__line--role");
    if (!line.length) {
      div.appendChild(doc.createElement("br"));
      return div;
    }
    let run: RichChar[] = [];
    const flush = () => {
      if (run.length) div.appendChild(spanFor(doc, run.map((c) => c.ch).join(""), run[0].style));
      run = [];
    };
    for (const c of line) {
      if (run.length && !sameStyle(run[0].style, c.style)) flush();
      run.push(c);
    }
    flush();
    return div;
  });
  root.replaceChildren(...nodes);
}

const BLOCKS = new Set(["DIV", "P", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE"]);

function toHex(color: string): string | undefined {
  const c = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(c)) return c;
  if (/^#[0-9a-f]{3}$/.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c);
  if (!m) return undefined;
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
}

/** Gaya dari elemen (milik editor sendiri, atau tag/gaya bawaan peramban). */
function styleOf(el: HTMLElement, base: InlineStyle): InlineStyle {
  const style: InlineStyle = { ...base };
  const tag = el.tagName;
  const cls = el.classList;
  if (tag === "B" || tag === "STRONG" || cls.contains("rt-b")) style.bold = true;
  if (tag === "I" || tag === "EM" || cls.contains("rt-i")) style.italic = true;
  if (tag === "U" || tag === "INS" || cls.contains("rt-u")) style.underline = true;
  if (tag === "S" || tag === "STRIKE" || tag === "DEL" || cls.contains("rt-s")) style.strike = true;
  if (tag === "MARK" || cls.contains("rt-mark")) style.highlight = true;
  const css = el.style;
  if (css) {
    const weight = css.fontWeight;
    if (weight === "bold" || weight === "bolder" || Number(weight) >= 600) style.bold = true;
    else if (weight === "normal" || (weight && Number(weight) < 600)) delete style.bold;
    if (css.fontStyle === "italic" || css.fontStyle === "oblique") style.italic = true;
    else if (css.fontStyle === "normal") delete style.italic;
    const deco = `${css.textDecorationLine || ""} ${css.textDecoration || ""}`;
    if (deco.includes("underline")) style.underline = true;
    if (deco.includes("line-through")) style.strike = true;
  }
  const color = el.dataset?.color ?? (css?.color || el.getAttribute("color") || "");
  const hex = color ? toHex(color) : undefined;
  if (hex) style.color = hex;
  return style;
}

interface Target {
  node: Node;
  offset: number;
}

/**
 * Menelusuri DOM editor seperti yang dilihat pengguna: blok = baris, <br> =
 * baris baru (kecuali <br> pengisi baris kosong). Bila `target` diberikan,
 * `pos` = offset teks polos dari posisi DOM itu.
 */
function walk(root: HTMLElement, target?: Target): { lines: RichLine[]; pos: number } {
  const lines: RichLine[] = [];
  let cur: RichLine | null = null;
  let done = 0;
  let pos = -1;
  const here = () => done + (cur ? cur.length : 0);
  const ensure = () => (cur ??= []);
  const flush = () => {
    const line = cur ?? [];
    lines.push(line);
    done += line.length + 1;
    cur = null;
  };
  const isTarget = (node: Node, offset: number) => target && target.node === node && target.offset === offset && pos < 0;

  /** Apakah masih ada teks setelah node ini di dalam blok yang sama. */
  const hasTextAfter = (node: Node): boolean => {
    for (let n: Node | null = node; n && n !== root; n = n.parentNode) {
      if (n.nodeType === 1 && BLOCKS.has((n as HTMLElement).tagName)) return false;
      for (let s = n.nextSibling; s; s = s.nextSibling) {
        if (s.nodeType === 1 && BLOCKS.has((s as HTMLElement).tagName)) return false;
        if ((s.textContent ?? "").length || (s.nodeType === 1 && (s as HTMLElement).tagName === "BR")) return true;
      }
    }
    return false;
  };

  const visit = (node: Node, style: InlineStyle) => {
    if (node.nodeType === 3) {
      const text = (node as Text).data;
      for (let i = 0; i < text.length; i++) {
        if (isTarget(node, i)) pos = here();
        if (text[i] === "\n") flush();
        else ensure().push({ ch: text[i] === "\u00a0" ? " " : text[i], style });
      }
      if (isTarget(node, text.length)) pos = here();
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") {
      if (hasTextAfter(el)) flush();
      ensure();
      return;
    }
    const block = BLOCKS.has(el.tagName) && el !== root;
    const before = lines.length;
    if (block && cur) flush();
    const childStyle = block ? style : styleOf(el, style);
    const children = Array.from(el.childNodes);
    children.forEach((child, i) => {
      if (isTarget(el, i)) pos = here();
      visit(child, childStyle);
    });
    if (isTarget(el, children.length)) pos = here();
    if (block) {
      if (cur) flush();
      else if (lines.length === before) {
        // Blok kosong tanpa <br> tetap satu baris kosong.
        lines.push([]);
        done += 1;
      }
    }
  };

  const children = Array.from(root.childNodes);
  children.forEach((child, i) => {
    if (isTarget(root, i)) pos = here();
    visit(child, {});
  });
  if (isTarget(root, children.length)) pos = here();
  if (cur) flush();
  if (!lines.length) lines.push([]);
  const total = lines.reduce((n, l) => n + l.length + 1, 0) - 1;
  return { lines, pos: Math.min(pos < 0 ? total : pos, total) };
}

export function readDoc(root: HTMLElement): RichLine[] {
  return walk(root).lines;
}

/** Offset teks polos dari posisi DOM (node, offset) di dalam editor. */
export function domToOffset(root: HTMLElement, node: Node, offset: number): number {
  if (node !== root && !root.contains(node)) return 0;
  return walk(root, { node, offset }).pos;
}

/** Posisi DOM untuk offset teks polos, pada DOM hasil renderDoc. */
export function offsetToDom(root: HTMLElement, pos: number): Target {
  const rows = Array.from(root.children) as HTMLElement[];
  let rest = Math.max(0, pos);
  for (let i = 0; i < rows.length; i++) {
    const texts: Text[] = [];
    const tw = root.ownerDocument.createTreeWalker(rows[i], 4);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) texts.push(n as Text);
    const length = texts.reduce((n, t) => n + t.data.length, 0);
    if (rest <= length || i === rows.length - 1) {
      if (!texts.length) return { node: rows[i], offset: 0 };
      for (const t of texts) {
        if (rest <= t.data.length) return { node: t, offset: rest };
        rest -= t.data.length;
      }
      const last = texts[texts.length - 1];
      return { node: last, offset: last.data.length };
    }
    rest -= length + 1;
  }
  return { node: root, offset: 0 };
}
