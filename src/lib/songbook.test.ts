import { describe, expect, it } from "vitest";
import { parseSongbook } from "./songbook";

// Teks buatan sendiri dengan struktur seperti buku lagu (bukan lirik asli).
const TEXT = `
NNBT 1 LAGU CONTOH PERTAMA
Nama Pencipta 2002; ayat 2: Penulis Lain, 2009
Nama Penata dan tim, 2009
1=G 4/4
Versi 1
1
Baris satu bait satu,
baris dua bait satu.
2
Baris satu bait dua,
baris dua bait dua.
12
NNBT 2 LAGU KEDUA
Nama Pencipta Tanpa Tahun
Pencipta, 2002
1=E 4/4
Versi 1
1
Hanya satu bait di sini.
Refrein :     Baris reff pertama,
baris reff kedua.
2
Bait kedua setelah reff.
Versi 2
1
Bait versi kedua yang tidak diambil.
NNBT 3 TANPA NOMOR BAIT KASIH-Mu
1=D 3/4
Baris tunggal lagu ketiga.
`.split("\n");

describe("parseSongbook", () => {
  const songs = parseSongbook(TEXT);

  it("mengambil nomor dan judul", () => {
    expect(songs.map((s) => `${s.book} ${s.number} ${s.title}`)).toEqual([
      "NNBT 1 Lagu Contoh Pertama",
      "NNBT 2 Lagu Kedua",
      "NNBT 3 Tanpa Nomor Bait Kasih-Mu",
    ]);
  });

  it("hanya lirik: tanpa pencipta, nada dasar, versi, nomor halaman", () => {
    const all = songs.map((s) => s.lyrics).join("\n");
    expect(all).not.toMatch(/Pencipta|Penata|2002|1=G|Versi|^12$/m);
    expect(songs[1].lyrics.startsWith("[V1]\nHanya satu bait di sini.")).toBe(true);
    expect(songs[0].lyrics).toBe(
      "[V1]\nBaris satu bait satu,\nbaris dua bait satu.\n\n[V2]\nBaris satu bait dua,\nbaris dua bait dua.",
    );
  });

  it("mengenali reff dan melewati versi kedua", () => {
    expect(songs[1].lyrics).toContain("[C]\nBaris reff pertama,\nbaris reff kedua.");
    expect(songs[1].lyrics).not.toContain("versi kedua");
    // Reff diulang setelah setiap bait, seperti kebiasaan lagu jemaat.
    expect(songs[1].sequence).toBe("V1 C V2 C");
  });

  it("lagu tanpa nomor bait tetap terbaca", () => {
    expect(songs[2].lyrics).toBe("[V1]\nBaris tunggal lagu ketiga.");
  });
});

describe("bait dengan nomor sebaris (format \"Bait 2. …\")", () => {
  const lines = [
    "KJ. 900 Lagu Contoh Uji (KJ900.abc )",
    "Bait 1. Baris pertama bait satu,",
    "baris kedua bait satu.",
    "Bait 2. Baris pertama bait dua,",
    "baris kedua bait dua.",
    "Reff:",
    "baris reff satu,",
    "baris reff dua.",
    "Bait 3. Baris pertama bait tiga.",
    "Referensi Ayat:",
    "Bait 1: Mzm 1:1-2; Yes 2:3",
    "Bait 2: Yoh 3:16",
    "Dikutip dari contoh.co",
  ];

  it("memisahkan bait dan membuang rujukan ayat serta baris sumber", () => {
    const [song] = parseSongbook(lines);
    expect(song.number).toBe("900");
    expect(song.lyrics).toBe(
      [
        "[V1]\nBaris pertama bait satu,\nbaris kedua bait satu.",
        "[V2]\nBaris pertama bait dua,\nbaris kedua bait dua.",
        "[C]\nbaris reff satu,\nbaris reff dua.",
        "[V3]\nBaris pertama bait tiga.",
      ].join("\n\n"),
    );
  });

  it("nomor yang tidak urut tetap dianggap lirik", () => {
    const [song] = parseSongbook(["KJ. 901 Lagu Lain", "Bait 1. Satu", "3. bukan bait baru", "Bait 2. Dua"]);
    expect(song.lyrics).toBe("[V1]\nSatu\n3. bukan bait baru\n\n[V2]\nDua");
  });
});
