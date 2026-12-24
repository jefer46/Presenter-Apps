import { describe, expect, it } from "vitest";
import { songCodeOf, songDisplayTitle } from "./deck";
describe("judul lagu di slide lirik", () => {
  it("membuang kata menyanyi", () => {
    expect(songDisplayTitle("Menyanyi: Tak Kita Menyerahkan")).toBe("Tak Kita Menyerahkan");
    expect(songDisplayTitle("Nyanyian Pujilah Dia")).toBe("Pujilah Dia");
    expect(songDisplayTitle("Tuntun Aku, Tuhan Allah")).toBe("Tuntun Aku, Tuhan Allah");
  });
  it("mengambil nomor lagu dari keterangan", () => {
    expect(songCodeOf("KJ 450:1-5")).toBe("KJ 450");
    expect(songCodeOf("NKB 207 · Nyanyian Penutup")).toBe("NKB 207");
    expect(songCodeOf("nnbt. No. 1")).toBe("NNBT 1");
    expect(songCodeOf("Saat Teduh")).toBeUndefined();
  });
});

describe("nama terjemahan Alkitab tidak ditampilkan", () => {
  it("keterangan ayat dan subjudul tanpa nama versi", async () => {
    const { bibleDeck } = await import("./deck");
    const { shownSubtitle } = await import("./service");
    const deck = bibleDeck(
      [{ book: 5, chapter: 30, verse: 11, text: "Ayat uji." }],
      { book: 5, startChapter: 30, startVerse: 11, endChapter: 30, endVerse: 11 },
      "Ulangan",
      "TB",
    );
    expect(deck.subtitle).toBeUndefined();
    expect(deck.slides[0].caption).toBe("Ulangan 30:11");
    expect(shownSubtitle({ kind: "bible", subtitle: "TB" })).toBeNull();
    expect(shownSubtitle({ kind: "bible", subtitle: "Pembacaan Alkitab" })).toBe("Pembacaan Alkitab");
  });
});
