import { describe, expect, it } from "vitest";
import { bookDisplayName, normalizeBookName, resolveBook } from "./bibleBooks";
import { formatReference, parseReferenceInput, type Reference } from "./reference";

const ref = (input: string, extra?: Map<string, number>): Reference | null => {
  const parsed = parseReferenceInput(input, extra);
  return parsed.kind === "reference" ? parsed.reference : null;
};

describe("resolveBook", () => {
  it("mengenali nama, singkatan, dan bahasa Inggris", () => {
    expect(resolveBook("Yohanes")).toBe(43);
    expect(resolveBook("yoh.")).toBe(43);
    expect(resolveBook("1 Yoh")).toBe(62);
    expect(resolveBook("1yoh")).toBe(62);
    expect(resolveBook("Mzm")).toBe(19);
    expect(resolveBook("Hakim-hakim")).toBe(7);
    expect(resolveBook("kisah para rasul")).toBe(44);
    expect(resolveBook("John")).toBe(43);
    expect(resolveBook("Psalms")).toBe(19);
  });

  it("memakai awalan nama lengkap", () => {
    expect(resolveBook("kejad")).toBe(1);
    expect(resolveBook("filip")).toBe(50);
    expect(resolveBook("filem")).toBe(57);
  });

  it("memakai singkatan dari file bila diberikan", () => {
    const extra = new Map([[normalizeBookName("Xyz."), 5]]);
    expect(resolveBook("xyz", extra)).toBe(5);
    expect(resolveBook("xyz")).toBeNull();
  });
});

describe("parseReferenceInput", () => {
  it("ayat tunggal dan rentang", () => {
    expect(ref("yoh 3:16")).toEqual({ book: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 16 });
    expect(ref("Yoh. 3:16-18")).toEqual({ book: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 18 });
    expect(ref("yoh 3.16 – 18")).toEqual({ book: 43, startChapter: 3, startVerse: 16, endChapter: 3, endVerse: 18 });
  });

  it("pasal penuh, rentang pasal, dan lintas pasal", () => {
    expect(ref("1kor 13")).toEqual({ book: 46, startChapter: 13, startVerse: null, endChapter: 13, endVerse: null });
    expect(ref("mat 5-7")).toEqual({ book: 40, startChapter: 5, startVerse: null, endChapter: 7, endVerse: null });
    expect(ref("kej 1:26-2:3")).toEqual({ book: 1, startChapter: 1, startVerse: 26, endChapter: 2, endVerse: 3 });
  });

  it("hanya nama kitab", () => {
    expect(parseReferenceInput("mazmur")).toEqual({ kind: "book", book: 19 });
    expect(parseReferenceInput("2 sam")).toEqual({ kind: "book", book: 10 });
  });

  it("menolak masukan yang bukan referensi", () => {
    expect(parseReferenceInput("kasih itu sabar").kind).toBe("none");
    expect(parseReferenceInput("123").kind).toBe("none");
    expect(ref("yoh 3:18-16")).toBeNull();
    expect(ref("mat 7-5")).toBeNull();
  });
});

describe("formatReference", () => {
  const name = bookDisplayName(43, "indonesian");
  it("menulis referensi dengan rapi", () => {
    expect(formatReference(ref("yoh 3:16")!, name)).toBe("Yohanes 3:16");
    expect(formatReference(ref("yoh 3:16-18")!, name)).toBe("Yohanes 3:16–18");
    expect(formatReference(ref("yoh 3")!, name)).toBe("Yohanes 3");
    expect(formatReference(ref("yoh 3-4")!, name)).toBe("Yohanes 3–4");
    expect(formatReference(ref("yoh 3:16-4:2")!, name)).toBe("Yohanes 3:16–4:2");
  });

  it("nama kitab mengikuti bahasa Alkitab", () => {
    expect(bookDisplayName(43, "english")).toBe("John");
    expect(bookDisplayName(43, "german", "Joh.")).toBe("Joh");
  });
});
