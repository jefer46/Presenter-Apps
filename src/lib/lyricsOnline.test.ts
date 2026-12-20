import { describe, expect, it } from "vitest";
import { lyricsToSong, normalize, rankResults, scoreRecord, searchVariants, type LrclibRecord } from "./lyricsOnline";

const rec = (id: number, trackName: string, artistName: string, plainLyrics: string, extra: Partial<LrclibRecord> = {}): LrclibRecord => ({
  id,
  trackName,
  artistName,
  plainLyrics,
  ...extra,
});

const LYRICS = "Pagi cerah datang lagi\nBurung bernyanyi riang\n\nTerang terang hatiku\nSyukur selalu\n\nSenja tiba perlahan\nAngin berbisik pelan\n\nTerang terang hatiku\nSyukur selalu";

describe("lyrics search helpers", () => {
  it("normalizes apostrophes, accents and punctuation", () => {
    expect(normalize("S'bab Kau Besar!")).toBe("sbab kau besar");
    expect(normalize("Café  —  Pujian")).toBe("cafe pujian");
  });

  it("tries shorter forms of long queries", () => {
    expect(searchVariants("terang terang hatiku syukur selalu")).toEqual([
      "terang terang hatiku syukur selalu",
      "terang terang hatiku syukur",
      "terang hatiku syukur selalu",
    ]);
    expect(searchVariants("Pagi Cerah")).toEqual(["Pagi Cerah"]);
    expect(searchVariants("S'bab Kau")).toEqual(["S'bab Kau", "sbab kau"]);
  });

  it("ranks exact titles first and finds songs by a lyric line", () => {
    const records = [
      rec(1, "Pagi Cerah (Karaoke)", "Band A", LYRICS + "\nx"),
      rec(2, "Lagu Lain", "Penyanyi", "Tidak ada hubungannya sama sekali dengan pencarian ini"),
      rec(3, "Pagi Cerah", "Paduan Suara", LYRICS),
    ];
    expect(rankResults(records, "pagi cerah").map((r) => r.id)).toEqual([3, 1, 2]);
    const byLine = rankResults(records, "burung bernyanyi riang");
    expect(byLine[0].id).toBe(3);
    expect(byLine[0].snippet).toBe("Burung bernyanyi riang");
    expect(scoreRecord(records[1], "burung bernyanyi riang")).toBeLessThan(scoreRecord(records[2], "burung bernyanyi riang"));
  });

  it("merges duplicate uploads and drops instrumentals", () => {
    const records = [
      rec(1, "Pagi Cerah", "A", LYRICS),
      rec(2, "Pagi Cerah", "B", LYRICS),
      rec(3, "Pagi Cerah", "C", "", { instrumental: true }),
    ];
    const ranked = rankResults(records, "pagi cerah");
    expect(ranked).toHaveLength(1);
    expect(ranked[0].copies).toBe(2);
  });

  it("marks repeated stanzas as chorus and builds the display order", () => {
    const { lyrics, sequence } = lyricsToSong(`[Verse 1]\n${LYRICS.replace("\n\nTerang", "\n\nChorus:\nTerang")}`);
    expect(lyrics).toBe(
      "[V1]\nPagi cerah datang lagi\nBurung bernyanyi riang\n\n[C]\nTerang terang hatiku\nSyukur selalu\n\n[V2]\nSenja tiba perlahan\nAngin berbisik pelan",
    );
    expect(sequence).toBe("V1 C V2 C");
    expect(lyricsToSong("Satu baris\n\nDua baris").sequence).toBeNull();
  });

  it("splits long unbroken lyrics and finds repeated parts", () => {
    const a = ["A satu", "A dua", "A tiga", "A empat"];
    const b = ["B satu", "B dua", "B tiga", "B empat"];
    const { lyrics, sequence } = lyricsToSong([...a, ...b, ...a, ...b, ...b, "Penutup"].join("\n"));
    expect(sequence).toBe("V1 C V1 C C V2");
    expect(lyrics.split("\n\n").map((block) => block.split("\n")[0])).toEqual(["[V1]", "[C]", "[V2]"]);
  });
});
