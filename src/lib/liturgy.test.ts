import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSlides } from "./lyrics";
import {
  buildLyrics,
  findReferences,
  isReading,
  parseIndonesianDate,
  parseLiturgy,
  parseSongLine,
  titleCase,
  type DocParagraph,
} from "./liturgy";

type Opt = Partial<Omit<DocParagraph, "text">>;
const p = (text: string, opt: Opt = {}): DocParagraph => ({
  text,
  bold: "none",
  italic: "none",
  numbered: false,
  align: "both",
  style: null,
  ...opt,
});
const center = (text: string, opt: Opt = {}) => p(text, { align: "center", bold: "all", ...opt });
const heading = (text: string) => p(text, { bold: "all" });
const blank = () => p("");

// Dokumen contoh dengan struktur seperti tata ibadah Minggu (teks buatan sendiri).
const DOC: DocParagraph[] = [
  center("TATA IBADAH"),
  center("HARI MINGGU BENTUK I"),
  center("Minggu, 2 Agustus 2026", { bold: "none", italic: "all" }),
  heading("PERSIAPAN "),
  heading("PANGGILAN BERIBADAH"),
  p("Penyelenggara Ibadah :"),
  p("Mari bersukacita di hadapan Tuhan."),
  p("Menyanyi KJ. No. 10. LAGU PEMBUKA", { bold: "some" }),
  p("Baris bait satu a", { italic: "all" }),
  p("Baris bait satu b", { italic: "all" }),
  blank(),
  p("TAHBISAN (Jemaat berdiri)", { bold: "some", italic: "all" }),
  p("P\tPertolongan kita ada di dalam nama Tuhan."),
  p("J\tAmin."),
  heading("SALAM"),
  p("P\tSalam sejahtera bagi saudara."),
  p("J\tAmin."),
  blank(),
  heading("PENGAKUAN IMAN (Jemaat berdiri)"),
  p("P\tMarilah kita mengaku iman kita :"),
  p("P+J\tPengakuan Iman Rasuli :"),
  p("Aku percaya kepada contoh teks pengakuan iman."),
  blank(),
  heading("HUKUM TUHAN"),
  p("P \tDengarkanlah Hukum TUHAN : Keluaran 20:1-17.", { bold: "some" }),
  p("Menyanyi NKB. No. 5:1-2. LAGU DENGAN REFF", { bold: "some" }),
  p("Bait satu baris a", { numbered: true }),
  p("Bait satu baris b"),
  p("Refrein:\tReff baris a"),
  p("Reff baris b"),
  p("Bait dua baris a", { numbered: true }),
  p("Bait dua baris b. Refrein"),
  blank(),
  heading("DOA DAN PEMBACAAN ALKITAB"),
  p("P \tMarilah kita berdoa : …"),
  p("P \tMarilah kita membaca Alkitab : YEREMIA 31 : 1 - 14.", { bold: "some" }),
  p("P \tBerbahagialah yang mendengar firman. Amin"),
  blank(),
  p("Nyanyian Jemaat (sebelum khotbah)", { bold: "some", italic: "all" }),
  p("Baris biasa dengan kata tebal", { bold: "some" }),
  blank(),
  heading("DOA UMUM (Jemaat duduk)"),
  p("P \tMarilah kita berdoa :"),
  p("Doa persembahan", { numbered: true }),
  p("Doa syafaat", { numbered: true }),
  heading("NYANYIAN PENUTUP (Jemaat berdiri)"),
  p("Menyanyi PKJ. 3 - Lagu Penutup", { bold: "some" }),
  p("Baris penutup", { italic: "all" }),
  blank(),
  heading("BERKAT "),
  p("P\t\tTerimalah berkat Tuhan :"),
  p("\t\tTuhan memberkati saudara."),
  p("J\t\t"),
  center("Saat Teduh"),
  center("\t\t“Lagu Tanpa Nomor”"),
  center("\t\tBaris satu", { bold: "none" }),
  center("\t\tBaris dua", { bold: "none" }),
];

describe("bagian kecil", () => {
  it("titleCase", () => {
    expect(titleCase("TATA IBADAH HARI MINGGU BENTUK I")).toBe("Tata Ibadah Hari Minggu Bentuk I");
    expect(titleCase("DOA DAN PEMBACAAN")).toBe("Doa dan Pembacaan");
    expect(titleCase("Sudah Campuran")).toBe("Sudah Campuran");
  });

  it("tanggal Indonesia", () => {
    expect(parseIndonesianDate("Minggu, 2 Agustus 2026")).toBe("2026-08-02");
    expect(parseIndonesianDate("tanpa tanggal")).toBeNull();
  });

  it("baris lagu", () => {
    expect(parseSongLine("Menyanyi NNBT. No. 1. PUJILAH DIA ")).toEqual({
      book: "NNBT", number: "1", verses: undefined, title: "Pujilah Dia",
    });
    expect(parseSongLine("Menyanyi KJ. 412 - Tuntun Aku, Tuhan Allah")).toMatchObject({ book: "KJ", number: "412", title: "Tuntun Aku, Tuhan Allah" });
    expect(parseSongLine("Menyanyi KJ. No. 450:1-5. HIDUP KITA")).toMatchObject({ number: "450", verses: "1-5" });
    expect(parseSongLine("Nyanyian Jemaat (sebelum khotbah)")).toBeNull();
    expect(parseSongLine("Marilah kita menyanyi")).toBeNull();
  });

  it("lirik dengan reff dan pengulangan", () => {
    const { lyrics, sequence } = buildLyrics([
      { text: "a1", numbered: true },
      { text: "Refrein:\tr1", numbered: false },
      { text: "r2", numbered: false },
      { text: "b1", numbered: true },
      { text: "b2 Refrein", numbered: false },
      { text: "c1", numbered: true },
    ]);
    expect(lyrics).toBe("[V1]\na1\n\n[C]\nr1\nr2\n\n[V2]\nb1\nb2\n\n[V3]\nc1");
    expect(sequence).toBe("V1 C V2 C V3");
  });

  it("referensi di dalam kalimat", () => {
    const [yer] = findReferences("Marilah kita membaca Alkitab : YEREMIA 31 : 1 - 14.");
    expect(yer.text).toBe("Yeremia 31:1-14");
    expect(isReading(yer)).toBe(true);
    const [mzm] = findReferences("Mazmur 30:6. “Sebab sesaat saja Ia murka, tetapi seumur hidup”");
    expect(isReading(mzm)).toBe(false); // ayat sudah dikutip
    const [cite] = findReferences("Kalimat kutipan yang cukup panjang sekali untuk satu slide penuh di layar (1 Yohanes 2:1)");
    expect(cite.text).toBe("1 Yohanes 2:1");
    expect(isReading(cite)).toBe(false); // rujukan di akhir kutipan
  });
});

describe("parseLiturgy", () => {
  const draft = parseLiturgy(DOC);
  const kinds = draft.items.map((i) => `${i.kind}:${i.title}`);

  it("kepala dokumen", () => {
    expect(draft.title).toBe("Tata Ibadah · Hari Minggu Bentuk I");
    expect(draft.date).toBe("2026-08-02");
  });

  it("urutan butir", () => {
    expect(kinds).toEqual([
      "text:Panggilan Beribadah",
      "song:Lagu Pembuka",
      "text:Tahbisan",
      "text:Salam",
      "text:Pengakuan Iman",
      "text:Hukum Tuhan",
      "bible:Keluaran 20:1-17",
      "song:Lagu dengan Reff",
      "text:Doa dan Pembacaan Alkitab",
      "bible:Yeremia 31:1-14",
      "text:Doa dan Pembacaan Alkitab (lanjutan)",
      "text:Nyanyian Jemaat",
      "text:Doa Umum",
      "song:Lagu Penutup",
      "text:Berkat",
      "song:Lagu Tanpa Nomor",
    ]);
  });

  const item = (title: string) => draft.items.find((i) => i.title === title)!;
  const slides = (title: string) => buildSlides(item(title).body).map((s) => s.text);

  it("judul bagian berurutan digabung dan label dipakai sebagai peran", () => {
    expect(slides("Panggilan Beribadah")).toEqual([
      "# PERSIAPAN",
      "# PANGGILAN BERIBADAH",
      "P: Mari bersukacita di hadapan Tuhan.",
    ]);
  });

  it("liturgi berbalas: jawaban jemaat satu slide dengan pemimpin", () => {
    expect(slides("Tahbisan")).toEqual(["# TAHBISAN\nJemaat berdiri", "P: Pertolongan kita ada di dalam nama Tuhan.\nJ: Amin."]);
    expect(item("Tahbisan").subtitle).toBe("Jemaat berdiri");
  });

  it("pengakuan iman dibaca bersama", () => {
    expect(slides("Pengakuan Iman").slice(1)).toEqual([
      "P: Marilah kita mengaku iman kita\nP+J: Pengakuan Iman Rasuli",
      "P+J: Aku percaya kepada contoh teks pengakuan iman.",
    ]);
  });

  it("lagu: kode, bait, reff, dan urutan", () => {
    const song = item("Lagu dengan Reff");
    expect(song.subtitle).toBe("NKB 5:1-2");
    expect(song.songBook).toBe("NKB");
    expect(song.songNumber).toBe("5");
    expect(song.sequence).toBe("V1 C V2 C");
    expect(item("Lagu Penutup").subtitle).toBe("PKJ 3 · Nyanyian Penutup · Jemaat berdiri");
    expect(item("Lagu Tanpa Nomor").body).toBe("[V1]\nBaris satu\nBaris dua");
  });

  it("tempat isian dibersihkan dan pokok doa menjadi satu slide", () => {
    expect(slides("Doa dan Pembacaan Alkitab")).toContain("P: Marilah kita berdoa");
    // Baris sebagian tebal tanpa keterangan bukan judul bagian.
    expect(slides("Nyanyian Jemaat")).toEqual(["# Nyanyian Jemaat\nsebelum khotbah", "Baris biasa dengan kata tebal"]);
    expect(slides("Doa Umum").slice(1)).toEqual(["P: Marilah kita berdoa", "Doa persembahan\nDoa syafaat"]);
  });

  it("baris lanjutan bertab digabung, baris kosong J diabaikan", () => {
    expect(slides("Berkat")).toEqual(["# BERKAT", "P: Terimalah berkat Tuhan : Tuhan memberkati saudara."]);
  });
});

// Uji dengan dokumen asli (tidak di-commit):
// LITURGY_JSON=/path/paragraf.json npx vitest run liturgy
const realFile = process.env.LITURGY_JSON;
describe.runIf(!!realFile)("dokumen asli", () => {
  it("dapat diurai", () => {
    const draft = parseLiturgy(JSON.parse(readFileSync(realFile!, "utf8")));
    console.log(JSON.stringify(draft, null, 2));
    expect(draft.items.length).toBeGreaterThan(5);
  });
});

describe("simbol peran P / J / P+J", () => {
  it("tetap terbawa di setiap slide bila teks panjang dipecah", () => {
    const long = Array.from({ length: 30 }, (_, k) => `Kalimat pengakuan bersama nomor ${k + 1}.`).join(" ");
    const doc = [heading("PENGAKUAN"), p(`P+J : ${long}`), p("P : Kalimat pemimpin.")];
    const item = parseLiturgy(doc).items.find((x) => x.kind === "text")!;
    const slides = buildSlides(item.body, null, 4);
    const withText = slides.filter((s) => !s.text.startsWith("# "));
    expect(withText.length).toBeGreaterThan(2);
    // Setiap baris isi di setiap slide diawali simbolnya.
    for (const s of withText) {
      for (const line of s.text.split("\n")) expect(line).toMatch(/^(P\+J|P|J): /);
    }
    expect(withText.filter((s) => s.text.startsWith("P+J: ")).length).toBeGreaterThan(1);
  });

  it("baris tanpa simbol setelah label pemimpin dibaca P", () => {
    const doc = [heading("BERKAT"), p("Penyelenggara Ibadah :"), p("Tuhan memberkati engkau.")];
    const item = parseLiturgy(doc).items.find((x) => x.kind === "text")!;
    expect(item.body).toContain("P: Tuhan memberkati engkau.");
  });
});

describe("lagu dengan nomor bait diketik manual", () => {
  it("memisahkan bait, juga bila antarbait ada baris kosong", () => {
    const draft = parseLiturgy([
      heading("NYANYIAN"),
      p("Menyanyi KJ. No. 999. LAGU UJI"),
      p("1. Baris satu bait satu,"),
      p("baris dua bait satu."),
      blank(),
      p("2. Baris satu bait dua,"),
      p("baris dua bait dua."),
      blank(),
      p("Bait 3. Baris satu bait tiga."),
      blank(),
      heading("DOA"),
      p("P\tMari berdoa."),
    ]);
    const song = draft.items.find((i) => i.kind === "song")!;
    expect(song.body).toBe(
      "[V1]\nBaris satu bait satu,\nbaris dua bait satu.\n\n[V2]\nBaris satu bait dua,\nbaris dua bait dua.\n\n[V3]\nBaris satu bait tiga.",
    );
    expect(draft.items.some((i) => i.kind === "text" && i.body.includes("Mari berdoa."))).toBe(true);
  });

  it("penomoran Word dengan baris kosong antarbait tetap satu lagu", () => {
    const draft = parseLiturgy([
      p("Menyanyi NKB 1 Lagu Uji Dua"),
      p("Bait satu.", { numbered: true }),
      blank(),
      p("Bait dua.", { numbered: true }),
      blank(),
      p("P\tSesudah lagu."),
    ]);
    const song = draft.items.find((i) => i.kind === "song")!;
    expect(song.body).toBe("[V1]\nBait satu.\n\n[V2]\nBait dua.");
  });

  it("buildLyrics: angka yang tidak urut tetap lirik", () => {
    expect(buildLyrics([{ text: "1. Satu", numbered: false }, { text: "3. tiga", numbered: false }]).lyrics).toBe("[V1]\nSatu\n3. tiga");
  });
});
