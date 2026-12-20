import { describe, expect, it } from "vitest";
import { formatSelection } from "./formatEdit";
import { parseInline, splitInline, stripInline } from "./richText";
import { splitLongText } from "./text";

const sel = (text: string, part: string) => [text.indexOf(part), text.indexOf(part) + part.length] as const;

describe("format teks (richText)", () => {
  it("parses bold, italic, underline, strike, highlight and colour", () => {
    expect(parseInline("a **b** *c* __d__ ~~e~~ ==f== {#E11D48|g}")).toEqual([
      { text: "a ", style: {} },
      { text: "b", style: { bold: true } },
      { text: " ", style: {} },
      { text: "c", style: { italic: true } },
      { text: " ", style: {} },
      { text: "d", style: { underline: true } },
      { text: " ", style: {} },
      { text: "e", style: { strike: true } },
      { text: " ", style: {} },
      { text: "f", style: { highlight: true } },
      { text: " ", style: {} },
      { text: "g", style: { color: "#e11d48" } },
    ]);
    expect(parseInline("***x***")).toEqual([{ text: "x", style: { bold: true, italic: true } }]);
  });

  it("keeps old lyrics with stray markers unchanged", () => {
    for (const line of ["5 * 3 = 15", "Reff *", "a == b", "{kurung} dan }", "snake_case", "** catatan", "\\* bintang"]) {
      expect(stripInline(line)).toBe(line === "\\* bintang" ? "* bintang" : line);
    }
    expect(stripInline("P: **Tuhan** baik\n# {#ffffff|JUDUL}")).toBe("P: Tuhan baik\n# JUDUL");
  });

  it("reopens a format cut by a slide split", () => {
    const parts = splitInline("**Kasih Tuhan sungguh besar, setia selamanya.** Amin", (plain) => splitLongText(plain, 30));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.map(stripInline).join(" ")).toBe("Kasih Tuhan sungguh besar, setia selamanya. Amin");
    expect(parseInline(parts[0]).every((s) => s.style.bold)).toBe(true);
    expect(parseInline(parts[1])[0].style.bold).toBe(true);
  });
});

describe("tombol format (formatEdit)", () => {
  it("toggles bold on and off for the selection", () => {
    const text = "P: Tuhan itu baik";
    const on = formatSelection(text, ...sel(text, "Tuhan"), { kind: "toggle", key: "bold" })!;
    expect(on.text).toBe("P: **Tuhan** itu baik");
    expect(on.text.slice(on.start, on.end)).toBe("Tuhan");
    const off = formatSelection(on.text, on.start, on.end, { kind: "toggle", key: "bold" })!;
    expect(off.text).toBe(text);
  });

  it("formats the word under the cursor and keeps role and heading markers outside", () => {
    expect(formatSelection("J: kasih setia", 5, 5, { kind: "toggle", key: "italic" })!.text).toBe("J: *kasih* setia");
    const text = "# BACAAN\nP: satu dua\n[C]\ntiga";
    const all = formatSelection(text, 0, text.length, { kind: "toggle", key: "underline" })!;
    expect(all.text).toBe("# __BACAAN__\nP: __satu dua__\n[C]\n__tiga__");
  });

  it("adds colour, clears formats and changes case", () => {
    const coloured = formatSelection("Haleluya Amin", 0, 8, { kind: "color", color: "#FACC15" })!;
    expect(coloured.text).toBe("{#facc15|Haleluya} Amin");
    const bold = formatSelection(coloured.text, 0, coloured.text.length, { kind: "toggle", key: "bold" })!;
    expect(stripInline(bold.text)).toBe("Haleluya Amin");
    expect(formatSelection(bold.text, 0, bold.text.length, { kind: "clear" })!.text).toBe("Haleluya Amin");
    expect(formatSelection("amin", 0, 4, { kind: "case" })!.text).toBe("AMIN");
    expect(formatSelection("AMIN", 0, 4, { kind: "case" })!.text).toBe("amin");
  });

  it("escapes literal markers when rewriting a line", () => {
    const out = formatSelection("5 * 3 hasil", 6, 11, { kind: "toggle", key: "bold" })!;
    expect(stripInline(out.text)).toBe("5 * 3 hasil");
    expect(parseInline(out.text).at(-1)).toEqual({ text: "hasil", style: { bold: true } });
  });

  it("returns null on an empty line", () => {
    expect(formatSelection("a\n\nb", 2, 2, { kind: "toggle", key: "bold" })).toBeNull();
  });
});
