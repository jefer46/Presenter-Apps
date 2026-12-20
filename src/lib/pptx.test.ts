import { describe, expect, it } from "vitest";
import { pptxToItems, titleFromFile, type PptxSlide } from "./pptx";

const slide = (number: number, title: string | null, lines: string[], mediaId: number | null = null): PptxSlide => ({
  number,
  title,
  lines,
  notes: null,
  image: null,
  mediaId,
});

describe("pptxToItems", () => {
  it("turns each slide into an editable liturgy item with its background", () => {
    const items = pptxToItems([slide(1, "Salam", ["P: Kasih karunia", "J: Amin"], 7), slide(2, null, ["Baris tanpa judul"])]);
    expect(items).toEqual([
      { kind: "text", title: "Salam", subtitle: "Slide 1", body: "# Salam\nP: Kasih karunia\nJ: Amin", backgroundId: 7 },
      { kind: "text", title: "Baris tanpa judul", subtitle: "Slide 2", body: "Baris tanpa judul", backgroundId: null },
    ]);
  });

  it("joins consecutive slides with the same title and background", () => {
    const items = pptxToItems([
      slide(3, "Lagu Pujian", ["Bait satu"], 2),
      slide(4, "Lagu Pujian", ["Bait dua"], 2),
      slide(5, "Lagu Pujian", ["Bait tiga"], 9),
    ]);
    expect(items.map((i) => [i.subtitle, i.body])).toEqual([
      ["Slide 3–4", "# Lagu Pujian\nBait satu\n\nBait dua"],
      ["Slide 5", "# Lagu Pujian\nBait tiga"],
    ]);
  });

  it("keeps picture-only slides and names them by number", () => {
    const [item] = pptxToItems([slide(6, null, [], 4)]);
    expect(item).toMatchObject({ title: "Slide 6", body: "", backgroundId: 4 });
  });

  it("names the service after the file", () => {
    expect(titleFromFile("C:\\Users\\a\\Ibadah Natal.pptx")).toBe("Ibadah Natal");
    expect(titleFromFile("/home/a/x.PPTX")).toBe("x");
  });
});
