import { describe, expect, it } from "vitest";
import {
  dateTile,
  keywordLogo,
  setWartaKeywordLogos,
  servicePage,
  setWartaLogo,
  WARTA_THEMES,
  copyForNextWeek,
  emptyFields,
  enterMoney,
  kolomTable,
  longDate,
  newService,
  newWarta,
  offeringTable,
  pagePlainText,
  parseMoney,
  parsePage,
  parsePastedGrid,
  parseWarta,
  rupiah,
  serializeWarta,
  spokenTime,
  tablePages,
  timeText,
  wartaSlides,
  type WartaDoc,
} from "./warta";

describe("tanggal dan jam", () => {
  it("menulis hari otomatis", () => {
    expect(longDate("2026-12-29")).toBe("Selasa, 29 Desember 2026");
    expect(longDate("2027-01-03")).toBe("Minggu, 3 Januari 2027");
    expect(longDate("bukan tanggal")).toBe("bukan tanggal");
  });

  it("menyebut jam dengan bagian hari", () => {
    expect(spokenTime("14.00")).toBe("2 Siang");
    expect(spokenTime("07:30")).toBe("7.30 Pagi");
    expect(spokenTime("12.00")).toBe("12 Siang");
    expect(spokenTime("17.00")).toBe("5 Sore");
    expect(spokenTime("19.00")).toBe("7 Malam");
    expect(spokenTime("00.00")).toBe("12 Malam");
    expect(spokenTime("25.00")).toBeNull();
    expect(timeText({ time: "14.00", zone: "WITA", spoken: true })).toBe("14.00 WITA (2 Siang)");
    expect(timeText({ time: "14.00", zone: "WITA", spoken: false })).toBe("14.00 WITA");
  });
});

describe("Rupiah dan tanda kali", () => {
  it("membaca angka dengan titik dan Rp", () => {
    expect(parseMoney("Rp 1.250.000")).toEqual({ value: 1250000, count: 1 });
    expect(parseMoney("500000+490000")).toEqual({ value: 990000, count: 2 });
    expect(parseMoney("abc")).toBeNull();
    expect(rupiah(990000)).toBe("Rp 990.000");
  });

  it("penjumlahan memberi tanda 2x", () => {
    expect(enterMoney("500000+490000")).toEqual({ v: "990000", x: 2 });
    expect(enterMoney("100.000+200.000+300.000")).toEqual({ v: "600000", x: 3 });
    // Mengubah angka tetap mempertahankan tanda yang dipilih.
    expect(enterMoney("750000", { v: "990000", x: 2 })).toEqual({ v: "750000", x: 2 });
    expect(enterMoney("")).toEqual({ v: "" });
  });

  it("slide menampilkan (2x), total tetap jumlah angka", () => {
    const table = offeringTable(3);
    table.rows[0][1] = { v: "990000", x: 2 };
    table.rows[1][1] = { v: "100000" };
    table.rows[2][2] = { v: "50000" };
    const [page] = tablePages(table, "hijau", 0);
    if (page.k !== "table") throw new Error("bukan tabel");
    expect(page.rows[0][1]).toEqual({ lines: ["Rp 990.000"], x: 2 });
    expect(page.total).toEqual(["TOTAL", "Rp 1.090.000", "Rp 50.000"]);
    expect(page.footnote).toBe("(2x) = gabungan 2 kali ibadah");
    expect(page.head).toEqual(["KLM", "PERSEMBAHAN", "DIAKONIA"]);
  });
});

describe("tabel", () => {
  it("beberapa keluarga dalam satu kolom", () => {
    const table = kolomTable(1);
    table.rows[0][1] = { v: "Kel. Contoh – Satu\nKel. Contoh – Dua" };
    const stack = tablePages(table, "biru", 0)[0];
    if (stack.k !== "table") throw new Error();
    expect(stack.rows[0][1].lines).toEqual(["Kel. Contoh – Satu", "Kel. Contoh – Dua"]);
    const slash = tablePages({ ...table, join: "slash" }, "biru", 0)[0];
    if (slash.k !== "table") throw new Error();
    expect(slash.rows[0][1].lines).toEqual(["Kel. Contoh – Satu / Kel. Contoh – Dua"]);
  });

  it("memecah tabel panjang ke beberapa slide dengan nomor halaman", () => {
    const table = kolomTable(20);
    table.rows.forEach((r, i) => (r[1] = { v: `Kel. Contoh ${i + 1}` }));
    const pages = tablePages(table, "hijau", 0);
    expect(pages.length).toBe(3);
    expect(pages.map((p) => (p.k === "table" ? p.page : ""))).toEqual(["1/3", "2/3", "3/3"]);
    const rows = pages.reduce((a, p) => a + (p.k === "table" ? p.rows.length : 0), 0);
    expect(rows).toBe(20);
    expect(tablePages(table, "hijau", 5).length).toBe(4);
  });

  it("baris tinggi dihitung saat memecah", () => {
    const table = kolomTable(6);
    table.rows.forEach((r) => (r[1] = { v: "Kel. A\nKel. B\nKel. C" }));
    expect(tablePages(table, "hijau", 0).length).toBe(2);
  });

  it("baris yang baru berisi nomor tidak ditampilkan", () => {
    const table = kolomTable(5);
    table.rows[0][1] = { v: "Kel. Contoh" };
    const [page] = tablePages(table, "hijau", 0);
    expect(page.k === "table" && page.rows.length).toBe(1);
  });

  it("menempel dari Excel", () => {
    expect(parsePastedGrid("1\tKel. A\r\n2\tKel. B\r\n")).toEqual([
      ["1", "Kel. A"],
      ["2", "Kel. B"],
    ]);
  });
});

describe("dokumen warta", () => {
  const base = () => newWarta("full", { date: "2027-01-03", columns: 4, church: "Jemaat Contoh", theme: "merah" });

  it("menyimpan dan membaca kembali", () => {
    const doc = base();
    expect(parseWarta(serializeWarta(doc))).toEqual(doc);
    expect(parseWarta("teks biasa")).toBeNull();
  });

  it("membuat slide berlayout warta dan teks polos untuk layar panggung", () => {
    const doc = base();
    const services = doc.sections.find((s) => s.kind === "services");
    if (services?.kind !== "services") throw new Error();
    services.services = [{ ...newService("IBADAH CONTOH", "2027-01-05"), time: "14.00", place: "Gedung Gereja" }];
    const slides = wartaSlides(serializeWarta(doc));
    expect(slides.every((s) => s.layout === "warta")).toBe(true);
    const page = parsePage(slides[1].text);
    expect(page).toMatchObject({ k: "service", name: "IBADAH CONTOH", date: "Selasa, 5 Januari 2027", time: "14.00 WITA (2 Siang)", theme: "merah" });
    expect(pagePlainText(slides[1].text)).toContain("Tempat: Gedung Gereja");
    expect(parsePage(slides[0].text)).toMatchObject({ k: "cover", church: "Jemaat Contoh", date: "Minggu, 3 Januari 2027" });
  });

  it("bagian yang disembunyikan tidak jadi slide", () => {
    const doc = base();
    const all = wartaSlides(serializeWarta(doc)).length;
    doc.sections[0].show = false;
    expect(wartaSlides(serializeWarta(doc)).length).toBe(all - 1);
  });

  it("menghitung isian kosong", () => {
    const doc: WartaDoc = { v: 1, theme: "hijau", date: "2027-01-03", rowsPerSlide: 0, sections: [{ id: "s", kind: "services", show: true, label: "Ibadah", services: [newService("IBADAH X")] }] };
    expect(emptyFields(doc)).toEqual(["IBADAH X: tanggal", "IBADAH X: jam", "IBADAH X: tempat"]);
  });

  it("salin untuk minggu berikutnya: tanggal +7, angka dikosongkan", () => {
    const doc = base();
    const services = doc.sections.find((s) => s.kind === "services");
    const pk = doc.sections.find((s) => s.kind === "table" && s.table.columns.some((c) => c.type === "money"));
    if (services?.kind !== "services" || pk?.kind !== "table") throw new Error();
    services.services[0].date = "2027-01-05";
    pk.table.rows[0][1] = { v: "100000", x: 2 };
    const next = copyForNextWeek(doc, "2027-01-10");
    const ns = next.sections.find((s) => s.kind === "services");
    const np = next.sections.find((s) => s.kind === "table" && s.table.columns.some((c) => c.type === "money"));
    expect(ns?.kind === "services" && ns.services[0].date).toBe("2027-01-12");
    expect(np?.kind === "table" && np.table.rows[0][1]).toEqual({ v: "" });
    expect(np?.kind === "table" && np.table.rows[0][0]).toEqual({ v: "1" });
  });
});

describe("desain warta", () => {
  it("kotak tanggal besar untuk desain Kartu Jadwal", () => {
    expect(dateTile("2026-12-29")).toEqual({ dow: "SELASA", day: "29", month: "DES 2026" });
    expect(dateTile("")).toBeNull();
  });
  it("sembilan desain, id unik", () => {
    expect(WARTA_THEMES).toHaveLength(9);
    expect(new Set(WARTA_THEMES.map((t) => t.id)).size).toBe(9);
  });
});

describe("logo per ibadah", () => {
  it("logo ibadah dipakai di slidenya; tanpa logo memakai logo gereja", () => {
    setWartaLogo("/m/gereja.png");
    const a = { ...newService("IBADAH PKB", "2026-12-29"), logo: "/m/pkb.png" };
    const b = newService("IBADAH WKI", "2026-12-29");
    const pa = servicePage(a, "hijau");
    const pb = servicePage(b, "hijau");
    expect(pa.k === "service" && pa.logo).toBe("/m/pkb.png");
    expect(pb.k === "service" && pb.logo).toBe("/m/gereja.png");
    setWartaLogo(null);
  });
  it("logo otomatis dari kata kunci nama ibadah; logo khusus tetap menang", () => {
    setWartaLogo("/m/gereja.png");
    setWartaKeywordLogos([
      { keyword: "wki", path: "/m/wki.png" },
      { keyword: "PEMUDA", path: "/m/pemuda.png" },
      { keyword: "PEMUDA WILAYAH", path: "/m/wilayah.png" },
    ]);
    const logo = (name: string, own: string | null = null) => {
      const p = servicePage({ ...newService(name), logo: own }, "hijau");
      return p.k === "service" ? p.logo : null;
    };
    expect(logo("IBADAH WKI")).toBe("/m/wki.png");
    expect(logo("Ibadah wki rayon 2")).toBe("/m/wki.png");
    expect(logo("IBADAH PEMUDA WILAYAH")).toBe("/m/wilayah.png");
    expect(logo("IBADAH PEMUDA")).toBe("/m/pemuda.png");
    // Kata kunci harus kata utuh: "WKIX" bukan WKI.
    expect(logo("IBADAH WKIX")).toBe("/m/gereja.png");
    expect(logo("IBADAH WKI", "/m/khusus.png")).toBe("/m/khusus.png");
    expect(keywordLogo("IBADAH LANSIA")).toBeNull();
    setWartaKeywordLogos([]);
    setWartaLogo(null);
  });
});
