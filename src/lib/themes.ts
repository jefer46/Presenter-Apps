// Katalog tema tampilan. Setiap tema punya tiga tata letak, seperti template
// desain: sampul (cover), isi (content), dan penutup (closing).
//
// Tampilan tema sepenuhnya CSS (gradien dan bentuk), tanpa gambar, sehingga
// ringan, tajam di resolusi apa pun, dan tanpa urusan lisensi gambar.
// Gaya ada di src/themes.css dengan selektor [data-theme="<id>"].

export interface Theme {
  id: string;
  name: string;
  /** Kapan tema ini cocok dipakai. */
  description: string;
  /** Terang = latar terang, cocok untuk ruangan yang terang/siang hari. */
  tone: "dark" | "light";
  /** Warna contoh untuk kartu pilihan. */
  swatch: [string, string, string];
  /**
   * Perkiraan lebar rata-rata huruf (em) untuk menghitung ukuran teks agar
   * muat. Huruf lebar seperti Montserrat butuh nilai lebih besar.
   */
  charWidth: number;
  /** Sama seperti charWidth, untuk huruf judul sampul/penutup. */
  titleCharWidth: number;
  /** Lebar area judul sampul (persen lebar slide), mengikuti src/themes.css. */
  coverWidth: number;
}

export const THEMES: readonly Theme[] = [
  {
    id: "samudra",
    name: "Samudra",
    description: "Biru laut dengan gelombang lembut. Tenang dan mudah dibaca, cocok untuk ibadah apa pun.",
    tone: "dark",
    swatch: ["#062a4a", "#0b6e7f", "#7fd3e0"],
    charWidth: 0.6,
    titleCharWidth: 0.66,
    coverWidth: 75,
  },
  {
    id: "fajar",
    name: "Fajar",
    description: "Gradien matahari terbit jingga-merah muda-ungu. Hangat dan penuh harapan.",
    tone: "dark",
    swatch: ["#ff9a62", "#f0607f", "#6d3fa0"],
    charWidth: 0.58,
    titleCharWidth: 0.62,
    coverWidth: 75,
  },
  {
    id: "terang",
    name: "Terang",
    description: "Minimalis latar putih gading dengan aksen terakota. Paling jelas di ruangan yang terang.",
    tone: "light",
    swatch: ["#f7f5f0", "#1b1d22", "#c2562b"],
    charWidth: 0.56,
    titleCharWidth: 0.6,
    coverWidth: 60,
  },
  {
    id: "kosmos",
    name: "Kosmos",
    description: "Langit malam berbintang dengan cahaya ungu. Modern, untuk ibadah malam dan pemuda.",
    tone: "dark",
    swatch: ["#0a0b1e", "#2b2a6b", "#a5b4fc"],
    charWidth: 0.57,
    titleCharWidth: 0.6,
    coverWidth: 56,
  },
  {
    id: "zaitun",
    name: "Zaitun",
    description: "Hijau zaitun dan krem dengan motif daun. Cocok untuk Masa Biasa (warna liturgi hijau).",
    tone: "dark",
    swatch: ["#1f3a2c", "#3d6b4f", "#d9c48a"],
    charWidth: 0.56,
    titleCharWidth: 0.5,
    coverWidth: 62,
  },
  {
    id: "mahkota",
    name: "Mahkota",
    description: "Hitam dan emas dengan bingkai elegan. Untuk Natal, Paskah, dan Perjamuan Kudus.",
    tone: "dark",
    swatch: ["#0c0c0d", "#1d1a14", "#d4af37"],
    charWidth: 0.55,
    titleCharWidth: 0.56,
    coverWidth: 72,
  },
  {
    id: "adven",
    name: "Adven",
    description: "Ungu tua dengan berkas cahaya. Untuk masa Adven dan Prapaskah (warna liturgi ungu).",
    tone: "dark",
    swatch: ["#2d1b4e", "#4b2a7b", "#e9c46a"],
    charWidth: 0.56,
    titleCharWidth: 0.56,
    coverWidth: 75,
  },
  {
    id: "pentakosta",
    name: "Pentakosta",
    description: "Merah dan jingga seperti lidah api. Untuk Pentakosta, KKR, dan ibadah penuh semangat.",
    tone: "dark",
    swatch: ["#3a0a0a", "#a3241a", "#ffb347"],
    charWidth: 0.6,
    titleCharWidth: 0.42,
    coverWidth: 75,
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Cahaya warna-warni lembut di balik panel kaca buram. Kekinian, untuk ibadah pemuda.",
    tone: "dark",
    swatch: ["#0d1020", "#7c3aed", "#22d3ee"],
    charWidth: 0.55,
    titleCharWidth: 0.56,
    coverWidth: 64,
  },
  {
    id: "geometri",
    name: "Geometri",
    description: "Bentuk datar merah, biru, dan kuning di atas krem. Ceria, untuk Sekolah Minggu dan acara keluarga.",
    tone: "light",
    swatch: ["#f2ebe0", "#e63946", "#1d3557"],
    charWidth: 0.6,
    titleCharWidth: 0.66,
    coverWidth: 48,
  },
];

export const DEFAULT_THEME_ID = "samudra";

/** Tema bawaan operator, dipakai untuk lagu/Alkitab di luar susunan ibadah. */
export const THEME_KEY = "presenter.themeId";

export function themeById(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID)!;
}

export function defaultThemeId(): string {
  return themeById(localStorage.getItem(THEME_KEY)).id;
}

/** Teks penutup bawaan. Baris "# " adalah judul utama. */
export const DEFAULT_CLOSING_TEXT = "# Tuhan Yesus Memberkati\nSampai jumpa di ibadah berikutnya";

/**
 * Teks sampul otomatis dari judul ibadah. Judul hasil impor Word berbentuk
 * "Tata Ibadah · Hari Minggu Bentuk I · Jemaat …": bagian pertama menjadi
 * label kecil di atas, bagian kedua judul utama, sisanya subjudul.
 */
export function autoCoverText(title: string): string {
  const parts = title
    .split(/\s+[·|•–—-]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 3) return [parts[0], `# ${parts[1]}`, ...parts.slice(2)].join("\n");
  if (parts.length === 2) return [`# ${parts[0]}`, parts[1]].join("\n");
  return `# ${title.trim() || "Selamat Beribadah"}`;
}

export interface CoverParts {
  /** Baris kecil di atas judul. */
  kicker: string[];
  title: string;
  subtitle: string[];
}

/**
 * Memecah teks sampul/penutup. Baris "# " adalah judul utama; baris di
 * atasnya menjadi label kecil dan baris di bawahnya subjudul. Tanpa "# ",
 * baris pertama adalah judul.
 */
export function parseCoverText(text: string): CoverParts {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const at = lines.findIndex((l) => l.startsWith("# "));
  if (at < 0) return { kicker: [], title: lines[0] ?? "", subtitle: lines.slice(1) };
  return { kicker: lines.slice(0, at), title: lines[at].slice(2).trim(), subtitle: lines.slice(at + 1) };
}
