import { describe, expect, it } from "vitest";
import { parseLiturgy, type DocParagraph } from "./liturgy";
import { buildSlides } from "./lyrics";
import { layoutOfSection, parsePraise, parseSermon, praiseBody, sermonBody } from "./sermon";

const p = (text: string, opt: Partial<DocParagraph> = {}): DocParagraph => ({
  text,
  bold: "none",
  italic: "none",
  numbered: false,
  align: "both",
  style: null,
  ...opt,
});
const heading = (text: string, opt: Partial<DocParagraph> = {}) => p(text, { bold: "all", ...opt });

describe("slide khotbah", () => {
  it("mengurai isian berlabel dan tanpa label", () => {
    expect(parseSermon("# KHOTBAH\nAyat: Yohanes 3:16\nTema: Kasih yang besar\nPelayan Firman: Pdt. Contoh")).toEqual({
      heading: "KHOTBAH",
      reference: "Yohanes 3:16",
      theme: "Kasih yang besar",
      preacher: "Pdt. Contoh",
    });
    expect(parseSermon("Roma 8:28\nSemua untuk kebaikan\nPdt. Lain")).toEqual({
      heading: "KHOTBAH",
      reference: "Roma 8:28",
      theme: "Semua untuk kebaikan",
      preacher: "Pdt. Lain",
    });
    expect(parseSermon(sermonBody({ theme: "T" }).split("\n").slice(1).join("\n")).preacher).toBe("");
  });

  it("penanda [Khotbah]/[Pujian] tidak dipecah per batas baris", () => {
    const slides = buildSlides(`${sermonBody({ reference: "Mzm 23:1", theme: "Gembala", preacher: "Pdt. X" })}`, null, 2);
    expect(slides).toHaveLength(1);
    expect(layoutOfSection(slides[0].sectionKey)).toBe("sermon");
    const praise = buildSlides(praiseBody("Sebelum Khotbah"), null, 1);
    expect(praise).toHaveLength(1);
    expect(layoutOfSection(praise[0].sectionKey)).toBe("praise");
    expect(parsePraise(praise[0].text)).toEqual({ heading: "PUJI-PUJIAN", subtitle: "Sebelum Khotbah" });
  });
});

describe("impor Word: khotbah dan puji-pujian", () => {
  const doc = [
    heading("PEMBACAAN ALKITAB"),
    p("P\tMarilah kita membaca Alkitab : ROMA 12 : 1 - 2."),
    p(""),
    heading("Nyanyian Jemaat (sebelum khotbah)", { bold: "some" }),
    p(""),
    heading("KHOTBAH"),
    p("P\tTema : HIDUP YANG BARU."),
    p("Pelayan Firman : Pdt. Uji Coba"),
    p(""),
    heading("Nyanyian Jemaat (sesudah khotbah)", { bold: "some" }),
    p(""),
    heading("PERSEMBAHAN"),
    p("P\tMarilah memberi."),
  ];

  it("membuat slide khotbah dengan ayat, tema, dan pelayan firman", () => {
    const items = parseLiturgy(doc).items;
    const sermon = items.find((i) => i.body.startsWith("[Khotbah]"))!;
    expect(sermon.title).toBe("Khotbah");
    expect(parseSermon(sermon.body.split("\n").slice(1).join("\n"))).toEqual({
      heading: "KHOTBAH",
      reference: "Roma 12:1-2",
      theme: "HIDUP YANG BARU.",
      preacher: "Pdt. Uji Coba",
    });
    const praise = items.filter((i) => i.body.startsWith("[Pujian]"));
    expect(praise.map((i) => [i.title, i.subtitle])).toEqual([
      ["Puji-pujian", "Sebelum Khotbah"],
      ["Puji-pujian", "Sesudah Khotbah"],
    ]);
    // Tidak ada sisa butir "Khotbah (lanjutan)".
    expect(items.some((i) => i.title === "Khotbah (lanjutan)")).toBe(false);
  });
});

describe("khotbah selalu satu slide", () => {
  it("baris kosong tidak memecah slide khotbah", () => {
    const body = "[Khotbah]\n# KHOTBAH\nAyat: Contoh 1:1-2\n\nTema: Tema contoh yang cukup panjang\n\nPelayan Firman: Pdt. Contoh A";
    const slides = buildSlides(body, null, 2);
    expect(slides).toHaveLength(1);
    expect(parseSermon(slides[0].text)).toEqual({
      heading: "KHOTBAH",
      reference: "Contoh 1:1-2",
      theme: "Tema contoh yang cukup panjang",
      preacher: "Pdt. Contoh A",
    });
  });

  it("tema yang ditulis lebih dari satu baris disambung", () => {
    const f = parseSermon("# KHOTBAH\nAyat: Contoh 2:3\nTema: Baris pertama tema\nbaris kedua tema\nPelayan Firman: Pdt. Contoh B");
    expect(f.theme).toBe("Baris pertama tema baris kedua tema");
    expect(f.preacher).toBe("Pdt. Contoh B");
  });
});
