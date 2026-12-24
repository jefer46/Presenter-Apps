import { afterEach, describe, expect, it } from "vitest";
import { applyDisplay } from "./display";
import { DEFAULT_SETTINGS } from "./settings";
import {
  CONTENT_MAX_SIZE,
  stylePosture,
  carryRoles,
  contentHeight,
  contentMaxSize,
  fitDeck,
  fitSize,
  parseLine,
  splitToFit,
  songTitleLayout,
} from "./fit";
import type { Deck } from "./deck";

const opts = { charWidth: 0.58, maxSize: CONTENT_MAX_SIZE, availableHeight: contentHeight(false, false), minSize: 5.2 };
const sizeOf = (text: string) =>
  fitSize(text.split("\n").map(parseLine), opts.availableHeight, opts.charWidth, CONTENT_MAX_SIZE);

describe("splitToFit", () => {
  it("leaves readable slides alone", () => {
    expect(splitToFit("P: Tuhan beserta kamu\nJ: Dan beserta rohmu", opts)).toHaveLength(1);
  });

  it("splits a long responsive reading into balanced readable slides", () => {
    const lines = Array.from({ length: 14 }, (_, i) => `${i % 2 ? "J" : "P"}: Baris bacaan berbalas nomor ${i + 1} yang cukup panjang`);
    const parts = splitToFit(["# BACAAN", ...lines].join("\n"), opts);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) expect(sizeOf(part)).toBeGreaterThanOrEqual(opts.minSize);
    expect(parts.join("\n").split("\n")).toEqual(["# BACAAN", ...lines]);
    expect(parts[0].split("\n").length).toBeGreaterThan(1);
  });

  it("splits one very long line at sentence breaks and keeps the speaker", () => {
    const sentence = "Kasih karunia dan damai sejahtera menyertai kita semua yang berkumpul di tempat ini.";
    const parts = splitToFit(`J: ${Array(8).fill(sentence).join(" ")}`, opts);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(part.startsWith("J: ")).toBe(true);
      expect(sizeOf(part)).toBeGreaterThanOrEqual(opts.minSize);
    }
  });

  it("never splits when the minimum is off", () => {
    expect(splitToFit(Array(30).fill("baris panjang sekali").join("\n"), { ...opts, minSize: 0 })).toHaveLength(1);
  });
});

describe("fitDeck", () => {
  it("renumbers split slides and keeps cover slides", () => {
    const long = Array.from({ length: 16 }, (_, i) => `Baris lirik ke-${i + 1} untuk lagu panjang`).join("\n");
    const deck: Deck = {
      key: "x",
      title: "Uji",
      slides: [
        { index: 0, sectionKey: "cover", label: "Sampul", text: "# Judul", layout: "cover" },
        { index: 1, sectionKey: "V1", label: "Bait 1", text: long },
      ],
    };
    const fitted = fitDeck(deck, null, 1);
    expect(fitted.slides.length).toBeGreaterThan(2);
    expect(fitted.slides.map((s) => s.index)).toEqual(fitted.slides.map((_, i) => i));
    expect(fitted.slides[0].layout).toBe("cover");
    expect(fitted.slides[1].label).toMatch(/^Bait 1 · 1\//);
  });
});

describe("balanced splitting", () => {
  it("divides a long line into even parts", () => {
    const sentence = "Kasih karunia dan damai sejahtera menyertai kita semua yang berkumpul di tempat ini.";
    const parts = splitToFit(`J: ${Array(7).fill(sentence).join(" ")}`, opts);
    const lengths = parts.map((p) => p.length);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(sentence.length * 1.5);
  });
});

describe("uniform font size", () => {
  afterEach(() => applyDisplay(DEFAULT_SETTINGS));
  const uniform = 6;
  const sizeAt = (text: string, song: boolean) =>
    fitSize(text.split("\n").map(parseLine), contentHeight(false, song), 0.6, uniform);

  it("uses one size for every slide and splits what does not fit, keeping the song title", () => {
    applyDisplay({ ...DEFAULT_SETTINGS, fontMode: "uniform", uniformFontSize: uniform });
    expect(contentMaxSize(1.3, 1)).toBe(uniform);
    const long = Array.from({ length: 6 }, (_, i) => `Baris lirik ke-${i + 1} yang lumayan panjang untuk lagu ini`).join("\n");
    const deck: Deck = {
      key: "x",
      title: "Lagu",
      slides: [
        { index: 0, sectionKey: "V1", label: "Bait 1", text: "Pendek", songTitle: "Lagu Uji" },
        { index: 1, sectionKey: "V2", label: "Bait 2", text: long, songTitle: "Lagu Uji" },
      ],
    };
    const fitted = fitDeck(deck, null, 1);
    expect(fitted.slides.length).toBeGreaterThan(2);
    for (const slide of fitted.slides) {
      expect(slide.songTitle).toBe("Lagu Uji");
      // Setiap slide tampil tepat pada ukuran seragam (tidak diperkecil).
      expect(sizeAt(slide.text, true)).toBe(uniform);
    }
    expect(fitted.slides.slice(1).map((s) => s.text).join("\n")).toBe(long);
  });

  it("is off by default, so short text still grows", () => {
    expect(contentMaxSize(1, 1)).toBe(CONTENT_MAX_SIZE);
  });

  it("repeats the speaker on a continuation slide that starts mid-turn", () => {
    expect(carryRoles(["P: Baris satu\nlanjutan satu", "lanjutan dua\nJ: Baris dua", "lanjutan tiga"])).toEqual([
      "P: Baris satu\nlanjutan satu",
      "P: lanjutan dua\nJ: Baris dua",
      "J: lanjutan tiga",
    ]);
    // Judul bagian mengakhiri giliran; P+J tetap utuh.
    expect(carryRoles(["P+J: Amin\n# DOA", "teks doa"])).toEqual(["P+J: Amin\n# DOA", "teks doa"]);
    expect(carryRoles(["P+J: Kami percaya", "kepada Allah"])).toEqual(["P+J: Kami percaya", "P+J: kepada Allah"]);
  });

  it("keeps P/J markers on every split slide of a responsive reading", () => {
    applyDisplay({ ...DEFAULT_SETTINGS, fontMode: "uniform", uniformFontSize: 8 });
    const sentence = "Kasih karunia dan damai sejahtera menyertai kita semua yang berkumpul di tempat ini.";
    const deck: Deck = {
      key: "y",
      title: "Liturgi",
      slides: [{ index: 0, sectionKey: "L", label: "Votum", text: `P: ${sentence}\nJ: ${sentence} ${sentence}\nP+J: ${sentence}` }],
    };
    const fitted = fitDeck(deck, null, 1);
    expect(fitted.slides.length).toBeGreaterThan(1);
    for (const slide of fitted.slides) expect(parseLine(slide.text.split("\n")[0]).role).toBeTruthy();
  });
});

describe("judul lagu", () => {
  it("stays on one line when it fits and wraps (up to 3 lines) when long", () => {
    expect(songTitleLayout("Amin", "KJ 1")).toEqual({ size: 5.6, lines: 1 });
    const long = songTitleLayout("Ku Berbahagia Yakin Teguh Yesus Abadi Kepunyaanku Aku Warisan-Nya Ditebus Dengan Darah Anak Domba", "NNBT 123");
    expect(long.lines).toBeGreaterThan(1);
    expect(long.lines).toBeLessThanOrEqual(3);
    expect(contentHeight(false, long)).toBeLessThan(contentHeight(false, songTitleLayout("Amin")));
  });
});

describe("keterangan sikap jemaat", () => {
  it("ditulis dalam kurung dan miring", () => {
    expect(stylePosture("Jemaat berdiri")).toBe("*(Jemaat berdiri)*");
    expect(stylePosture("(Jemaat duduk)")).toBe("*(Jemaat duduk)*");
    expect(stylePosture("Umat dimohon berdiri.")).toBe("*(Umat dimohon berdiri)*");
    expect(stylePosture("*(Jemaat berdiri)*")).toBe("*(Jemaat berdiri)*");
    expect(stylePosture("TAHBISAN (Jemaat berdiri)")).toBe("TAHBISAN *(Jemaat berdiri)*");
    expect(parseLine("# DOA (Jemaat duduk)")).toEqual({ text: "DOA *(Jemaat duduk)*", heading: true });
    // Kalimat biasa yang kebetulan memuat kata itu tidak diubah.
    expect(stylePosture("Seluruh jemaat berdiri memuji Tuhan")).toBe("Seluruh jemaat berdiri memuji Tuhan");
  });
});
