import { describe, expect, it } from "vitest";
import { docFromMarkup, plainOf, replaceRange, softBreak, SPACER, tidySpacers } from "./richDoc";
import { parseSections } from "./lyrics";

describe("baris jarak (Shift+Enter)", () => {
  const text = (d: ReturnType<typeof docFromMarkup>) => plainOf(d);

  it("Shift+Enter berulang menambah baris jarak, bukan pemisah slide", () => {
    let doc = docFromMarkup("P: Satu\nDua");
    let caret = "P: Satu".length;
    for (let i = 0; i < 3; i++) {
      const r = softBreak(doc, caret, caret);
      const t = tidySpacers(r.doc, r.caret, r.caret);
      doc = t.doc;
      caret = t.start;
    }
    const lines = text(doc).split("\n");
    expect(lines[0]).toBe("P: Satu");
    expect(lines.at(-1)).toBe("Dua");
    expect(lines.length).toBe(5);
    expect(lines.slice(1, -1).every((l) => l === SPACER)).toBe(true);
    // Tetap satu slide.
    expect(parseSections(text(doc))[0].slides).toHaveLength(1);
  });

  it("penanda dibuang saat baris jarak diisi teks", () => {
    const r = softBreak(docFromMarkup("Satu"), 4, 4);
    expect(text(r.doc)).toBe(`Satu\n${SPACER}`);
    const typed = replaceRange(r.doc, r.caret, r.caret, "Dua");
    const t = tidySpacers(typed.doc, typed.caret, typed.caret);
    expect(text(t.doc)).toBe("Satu\nDua");
    expect(t.start).toBe("Satu\nDua".length);
  });

  it("Shift+Enter di awal baris berisi teks mendorongnya turun", () => {
    const r = softBreak(docFromMarkup("Satu\nDua"), 5, 5);
    const t = tidySpacers(r.doc, r.caret, r.caret);
    expect(text(t.doc)).toBe(`Satu\n${SPACER}\nDua`);
    expect(t.start).toBe(`Satu\n${SPACER}\n`.length);
  });
});

describe("baris jarak dan batas baris per slide", () => {
  it("tidak dihitung sebagai baris dan tidak tertinggal di batas pecahan", () => {
    const S = SPACER;
    const slides = parseSections(`# Judul\n${S}\n${S}\n${S}\nBaris`, 4)[0].slides;
    expect(slides).toEqual([`# Judul\n${S}\n${S}\n${S}\nBaris`]);
    const split = parseSections(`A\n${S}\nB\nC\n${S}\nD\nE`, 3)[0].slides;
    expect(split).toEqual([`A\n${S}\nB\nC`, `D\nE`]);
  });
});
