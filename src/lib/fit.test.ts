import { describe, expect, it } from "vitest";
import { CONTENT_MAX_SIZE, contentHeight, fitDeck, fitSize, parseLine, splitToFit } from "./fit";
import type { Deck } from "./deck";

const opts = { charWidth: 0.58, scale: 1, availableHeight: contentHeight(false, false), minSize: 5.2 };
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
