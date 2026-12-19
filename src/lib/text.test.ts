import { describe, expect, it } from "vitest";
import { splitLongText } from "./text";

describe("splitLongText", () => {
  it("membiarkan teks pendek", () => {
    expect(splitLongText("  Pendek  saja. ")).toEqual(["Pendek saja."]);
    expect(splitLongText("   ")).toEqual([]);
  });

  it("memecah di akhir kalimat dengan panjang merata", () => {
    const a = "Kalimat pertama cukup panjang untuk diuji.";
    const b = "Kalimat kedua juga cukup panjang ya.";
    const parts = splitLongText(`${a} ${b}`, 50);
    expect(parts).toEqual([a, b]);
  });

  it("tidak pernah memotong kata dan tidak melebihi batas", () => {
    const text = Array.from({ length: 60 }, (_, i) => `kata${i}`).join(" ");
    const parts = splitLongText(text, 50);
    expect(parts.join(" ")).toBe(text);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(50);
  });
});
