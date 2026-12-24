import { describe, expect, it } from "vitest";
import { buildSlides, nextSelection, pickSongParts, songParts } from "./lyrics";

const labeled = "[V1]\nBaris satu\nBaris dua\n\n[C]\nReff satu\n\n[V2]\nBaris tiga";
const plain = "Paragraf satu\n\nParagraf dua\n\nParagraf tiga";

describe("pilih bait lagu", () => {
  it("bagian sesuai urutan tayang", () => {
    expect(songParts(labeled).map((p) => p.key)).toEqual(["V1", "C", "V2"]);
    expect(songParts(labeled, "V1 C V2 C").map((p) => p.key)).toEqual(["V1", "C", "V2", "C"]);
    expect(songParts(plain).map((p) => p.text)).toEqual(["Paragraf satu", "Paragraf dua", "Paragraf tiga"]);
  });

  it("semua atau tidak ada = lagu utuh", () => {
    const parts = songParts(labeled);
    expect(pickSongParts(parts, [])).toBeNull();
    expect(pickSongParts(parts, [0, 1, 2])).toBeNull();
  });

  it("bagian berpenanda menjadi urutan tayang", () => {
    const parts = songParts(labeled);
    const pick = pickSongParts(parts, [2, 0])!;
    expect(pick).toEqual({ sequence: "V1 V2", body: "" });
    expect(buildSlides(labeled, pick.sequence).map((s) => s.text)).toEqual(["Baris satu\nBaris dua", "Baris tiga"]);
  });

  it("lirik tanpa penanda atau dari internet ditulis sebagai isi", () => {
    expect(pickSongParts(songParts(plain), [0, 2])).toEqual({ sequence: null, body: "Paragraf satu\n\nParagraf tiga" });
    const online = pickSongParts(songParts(labeled), [1], true)!;
    expect(online.sequence).toBeNull();
    expect(buildSlides(online.body).map((s) => [s.sectionKey, s.text])).toEqual([["C", "Reff satu"]]);
  });

  it("klik, Ctrl+klik, Shift+klik", () => {
    const none = new Set<number>();
    const one = nextSelection(none, 1, { ctrl: false, shift: false }, null);
    expect([...one]).toEqual([1]);
    const two = nextSelection(one, 3, { ctrl: true, shift: false }, 1);
    expect([...two].sort()).toEqual([1, 3]);
    expect([...nextSelection(two, 3, { ctrl: true, shift: false }, 3)]).toEqual([1]);
    expect([...nextSelection(one, 4, { ctrl: false, shift: true }, 1)].sort()).toEqual([1, 2, 3, 4]);
    expect(nextSelection(one, 1, { ctrl: false, shift: false }, 1).size).toBe(0);
  });
});
