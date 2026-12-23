// Katalog tema tampilan. Setiap tema punya tiga tata letak, seperti template
// desain: sampul (cover), isi (content), dan penutup (closing).
//
// Tampilan tema sepenuhnya CSS (gradien dan bentuk), tanpa gambar, sehingga
// ringan, tajam di resolusi apa pun, dan tanpa urusan lisensi gambar.
// Gaya ada di src/themes.css dengan selektor [data-theme="<id>"].

export type ThemeGroup = "saya" | "klasik" | "modern" | "sinema" | "rohani" | "galeri" | "pola" | "loop" | "natal" | "tahunbaru";

export const THEME_GROUPS: [ThemeGroup, string][] = [
  ["saya", "Tema Saya"],
  ["klasik", "Klasik"],
  ["modern", "Modern"],
  ["sinema", "Video Loop"],
  ["rohani", "Video Loop Rohani"],
  ["galeri", "Galeri Latar"],
  ["pola", "Pola & Grafik"],
  ["loop", "Latar Bergerak"],
  ["natal", "Natal"],
  ["tahunbaru", "Tahun Baru"],
];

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
  group: ThemeGroup;
  /** Latar bergerak berulang (looping) di proyektor. */
  animated?: boolean;
  /** Lebar area teks isi (bagian dari lebar slide); bawaan 0,88. */
  textArea?: number;
}

/** Pengali lebar huruf agar perhitungan ukuran teks memakai lebar area teks tema. */
export function textWidthFactor(theme: Theme): number {
  return 0.88 / (theme.textArea ?? 0.88);
}

/** "Tema Saya" (dari gambar sendiri), diisi lewat setCustomThemeDefs. */
let customDefs: Theme[] = [];

export function setCustomThemeDefs(list: Theme[]): void {
  customDefs = list;
}

/** Semua tema: Tema Saya lalu katalog bawaan. */
export function allThemes(): readonly Theme[] {
  return customDefs.length ? [...customDefs, ...THEMES] : THEMES;
}

const CLASSIC: readonly Omit<Theme, "group">[] = [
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
  {
    id: "hitam",
    name: "Hitam Polos",
    description: "Latar hitam polos dengan teks putih. Paling hemat dan selalu terbaca; dipakai juga bila tema dari file ibadah tidak ada di komputer ini.",
    tone: "dark",
    swatch: ["#000000", "#1a1a1a", "#ffffff"],
    charWidth: 0.6,
    titleCharWidth: 0.66,
    coverWidth: 80,
  },
];

type Extra = [id: string, name: string, description: string, tone: Theme["tone"], swatch: Theme["swatch"], animated?: boolean];

/**
 * Tema tambahan (src/themes-extra.css). Hurufnya seragam per kelompok agar
 * perkiraan lebar huruf tetap akurat.
 */
function extra(group: ThemeGroup, list: Extra[], charWidth = 0.58, titleCharWidth = 0.6): Theme[] {
  return list.map(([id, name, description, tone, swatch, animated]) => ({
    id,
    name,
    description,
    tone,
    swatch,
    charWidth,
    titleCharWidth,
    coverWidth: 72,
    group,
    animated: animated ?? false,
  }));
}

const PATTERN = extra("pola", [
  ["kawung", "Kawung", "Motif batik kawung cokelat-emas. Khas Nusantara, untuk ibadah syukur dan budaya.", "dark", ["#2a1a10", "#6b4423", "#e3b66b"]],
  ["mozaik", "Mozaik", "Kaca patri warna permata di tepi slide. Agung, untuk ibadah raya dan perayaan.", "dark", ["#101528", "#2c3e8f", "#e0a43a"]],
  ["deko", "Deko Emas", "Kipas dan garis emas bergaya art deco di atas biru tua. Elegan dan formal.", "dark", ["#0c1a2e", "#14365e", "#d8b25a"]],
  ["heksagon", "Heksagon", "Pola sarang lebah garis tipis hijau toska. Modern dan rapi.", "dark", ["#06221f", "#0d4d46", "#5ee0c8"]],
  ["titik", "Titik Ceria", "Titik-titik halftone koral di atas krem. Terang dan ramah untuk acara keluarga.", "light", ["#fbf3ea", "#ef6f5e", "#283044"]],
  ["diagonal", "Diagonal", "Pita diagonal magenta dan ungu yang tegas. Energik, untuk ibadah pemuda.", "dark", ["#14081f", "#c0267e", "#7b5cff"]],
  ["kontur", "Kontur", "Garis kontur seperti peta bukit, hijau hutan. Tenang dan alami.", "dark", ["#0f2418", "#1f4a32", "#a7d7a0"]],
  ["origami", "Origami", "Bidang segitiga biru bertingkat seperti kertas lipat. Bersih dan modern.", "dark", ["#0a1e3c", "#1e4f8a", "#9cc9ff"]],
  ["salib-pola", "Salib Kecil", "Pola salib kecil samar di atas merah anggur. Untuk Jumat Agung dan Perjamuan.", "dark", ["#2a0a14", "#5c1528", "#f0c987"]],
  ["tenun", "Tenun", "Garis tenun ikat merah, hitam, dan emas di tepi. Hangat dan bercorak Nusantara.", "dark", ["#1a0d0a", "#8e2a1e", "#e7b04b"]],
]);

const LOOP = extra("loop", [
  ["bokeh", "Cahaya Bokeh", "Bulatan cahaya lembut melayang perlahan. Hangat untuk lagu penyembahan.", "dark", ["#120c24", "#5b2a86", "#ffc78a"], true],
  ["aurora-gerak", "Aurora Bergerak", "Tirai cahaya hijau-ungu yang bergerak pelan. Megah untuk ibadah malam.", "dark", ["#050b1a", "#14b8a6", "#8b5cf6"], true],
  ["bintang-kelip", "Bintang Berkelip", "Langit malam dengan bintang yang berkelip dan bergeser pelan.", "dark", ["#03061a", "#1c2560", "#e6ecff"], true],
  ["awan", "Awan Berarak", "Langit biru dengan awan yang berarak. Cerah untuk ibadah pagi dan anak.", "light", ["#d9eeff", "#7cc0f5", "#1f4e79"], true],
  ["ombak", "Ombak", "Gelombang laut yang terus bergulir di bagian bawah. Tenang dan menyejukkan.", "dark", ["#041c33", "#0b5d8a", "#7fe0f0"], true],
  ["sinar", "Sinar Surga", "Berkas cahaya dari atas yang berputar perlahan. Untuk pujian kemuliaan.", "dark", ["#1a1206", "#7a5414", "#ffe7a3"], true],
  ["partikel", "Partikel Emas", "Butiran emas naik perlahan seperti doa yang dinaikkan. Khidmat.", "dark", ["#0d0a05", "#3a2a10", "#f5c45a"], true],
  ["gradien", "Gradien Mengalir", "Warna lembut yang mengalir dan berganti perlahan. Kekinian dan netral.", "dark", ["#2b1055", "#d53369", "#2a9df4"], true],
  ["neon", "Garis Neon", "Garis cahaya neon yang melintas miring. Untuk ibadah pemuda dan KKR.", "dark", ["#05010f", "#ff2fb4", "#22e3ff"], true],
  ["riak", "Riak Air", "Lingkaran riak yang menyebar perlahan. Damai untuk doa dan perenungan.", "dark", ["#04202a", "#0e5160", "#9ee7f0"], true],
]);

const CHRISTMAS = extra("natal", [
  ["natal-klasik", "Natal Klasik", "Merah marun dan emas dengan hiasan bola dan bintang. Hangat khas Natal.", "dark", ["#4a0d12", "#8e1b22", "#f1c75b"]],
  ["malam-kudus", "Malam Kudus", "Langit malam, bintang Betlehem, dan siluet kota kecil. Untuk ibadah malam Natal.", "dark", ["#060c26", "#18245a", "#ffe9a8"]],
  ["natal-putih", "Natal Putih", "Putih bersalju dengan pohon cemara hijau dan aksen merah. Terang dan ceria.", "light", ["#f4f8fb", "#1f6b46", "#c8202f"]],
  ["salju", "Salju Turun", "Salju turun perlahan di atas malam biru dan pohon cemara.", "dark", ["#071a33", "#123b66", "#ffffff"], true],
  ["bintang-betlehem", "Bintang Betlehem", "Bintang besar bersinar dengan cahaya berdenyut dan langit berkelip.", "dark", ["#090720", "#2a1f5c", "#ffd56b"], true],
  ["lampu-natal", "Lampu Natal", "Untaian lampu warna-warni yang berkedip di atas hijau cemara.", "dark", ["#06241a", "#0f4a33", "#ff5a5a"], true],
  ["vl-natal-cemara", "Cemara Natal", "Ranting cemara berhias bola emas dan lampu kecil yang berkelip, bokeh hangat, dan salju lembut di atas hijau tua.", "dark", ["#062a25", "#0f4d43", "#d9a74a"], true],
  ["vl-natal-merah", "Merah Natal", "Merah menyala dengan sorot cahaya yang berdenyut, ranting cemara berlampu, dan kilau emas yang turun.", "dark", ["#5a0508", "#c41a1a", "#ffd36b"], true],
  ["vl-natal-bingkai", "Bingkai Natal", "Merah dengan bingkai emas yang berkilau, kepingan salju, dan salju yang turun perlahan.", "dark", ["#8e0a0f", "#d3151b", "#f2c35a"], true],
]);

const NEW_YEAR = extra("tahunbaru", [
  ["tahun-emas", "Tahun Baru Emas", "Hitam dan emas dengan taburan kilau. Mewah untuk ibadah akhir dan awal tahun.", "dark", ["#0a0a0a", "#2a2212", "#f2c94c"]],
  ["fajar-baru", "Fajar Baru", "Cakrawala dengan sinar matahari pertama. Penuh harapan untuk awal tahun.", "dark", ["#1b1f4a", "#e86a5c", "#ffd59e"]],
  ["konfeti", "Konfeti Ceria", "Konfeti warna-warni di atas putih. Ceria untuk syukur tahun baru keluarga.", "light", ["#fffaf2", "#ff6b6b", "#3d5afe"]],
  ["kembang-api", "Kembang Api", "Kembang api yang meletup bergantian di langit malam.", "dark", ["#05030f", "#1b1240", "#ffcf4a"], true],
  ["kilau-emas", "Kilau Emas", "Kilau emas yang berkedip dan sapuan cahaya yang melintas.", "dark", ["#0c0a06", "#3b2e12", "#ffd977"], true],
  ["konfeti-jatuh", "Konfeti Jatuh", "Konfeti berjatuhan perlahan di atas biru malam.", "dark", ["#0b1030", "#24307a", "#ff8fb1"], true],
]);

/** Tema Modern (src/themes-modern.css); lebar huruf judul mengikuti huruf judul masing-masing. */
const TITLE_WIDTH: Record<string, number> = {
  "malam-pujian": 0.52,
  "bingkai-emas": 0.52,
  panggung: 0.4,
  editorial: 0.56,
  "senja-krem": 0.52,
  duotone: 0.68,
};
const GALERI_TITLE: Record<string, number> = {
  "kertas-sobek": 0.52,
  "langit-injil": 0.42,
  "salib-merpati": 0.55,
};

const MODERN = extra("modern", [
  ["malam-pujian", "Malam Pujian", "Suasana konser ungu dengan bingkai garis emas dan judul bergaya kuas. Untuk ibadah pemuda dan malam pujian.", "dark", ["#2a0d3e", "#7a2a5f", "#f3dea4"]],
  ["cahaya-lembut", "Cahaya Lembut", "Navy gelap dengan lengkung ungu bercahaya dan label berbentuk pil. Bersih dan kekinian.", "dark", ["#121637", "#5242d8", "#b3a8ff"]],
  ["bingkai-emas", "Bingkai Emas", "Arang gelap dengan bingkai emas ganda dan huruf serif. Elegan untuk ibadah raya dan perayaan.", "dark", ["#121110", "#24211c", "#d9b768"]],
  ["kaca-warna", "Kaca Warna", "Gumpalan warna biru, merah muda, dan ungu yang melayang di balik kartu kaca buram.", "dark", ["#0a0f24", "#3b82f6", "#ec4899"], true],
  ["gradien-mesh", "Gradien Mesh", "Perpaduan warna merah muda, ungu, dan biru yang lembut. Ceria dan modern.", "dark", ["#2a0f52", "#ff6a88", "#00b4ff"]],
  ["panggung", "Lampu Panggung", "Sorot lampu panggung yang bergerak di atas siluet jemaat. Untuk KKR dan ibadah pemuda.", "dark", ["#05040c", "#7a5cff", "#8fd6ff"], true],
  ["editorial", "Editorial", "Putih gading dengan garis tipis dan aksen merah bata, seperti majalah. Jelas di ruangan terang.", "light", ["#f7f5f0", "#16171b", "#c2412d"]],
  ["lingkar", "Lingkar Biru", "Biru elektrik dengan lingkaran konsentris di samping. Segar dan berenergi.", "dark", ["#081650", "#1c48d6", "#9cc2ff"]],
  ["senja-krem", "Senja Krem", "Krem hangat dengan bentuk organik terakota dan hijau sage. Lembut untuk ibadah pagi.", "light", ["#f7efe4", "#c45e35", "#9bb59a"]],
  ["duotone", "Duotone", "Gradien magenta ke jingga yang tegas dengan lingkaran besar. Berani untuk acara pemuda.", "dark", ["#b0124f", "#e0325f", "#ff8a3d"]],
], 0.6, 0.62).map((t) => ({ ...t, titleCharWidth: TITLE_WIDTH[t.id] ?? t.titleCharWidth }));

/** Galeri Latar (src/themes-galeri.css): latar bergaya foto ibadah, digambar ulang dengan CSS/SVG. */
const GALERI = extra("galeri", [
  ["bokeh-malam", "Bokeh Malam", "Lingkaran cahaya merah muda dan ungu yang melayang pelan di atas gelap. Hangat untuk malam pujian.", "dark", ["#14041a", "#c23bff", "#ff7ad9"], true],
  ["bokeh-magenta", "Bokeh Magenta", "Hitam pekat dengan cakram cahaya magenta, merah muda, dan lavender yang bertumpuk dan melayang. Lembut untuk penyembahan.", "dark", ["#050208", "#c13cff", "#ff8de0"], true],
  ["partikel-kosmik", "Partikel Kosmik", "Biru tua dengan kabut toska bercahaya dan hamparan partikel cahaya yang berkilau. Megah dan tenang.", "dark", ["#031422", "#19c9e0", "#9ffcff"], true],
  ["nebula-toska", "Nebula Toska", "Awan nebula toska dengan butiran bintang yang berkelip. Tenang dan megah.", "dark", ["#021821", "#14a6be", "#7ff7ff"], true],
  ["garis-hijau", "Garis Hijau", "Hijau tua dengan berkas garis halus di sudut. Rapi dan teduh.", "dark", ["#084a39", "#0d6a52", "#d6e6c4"]],
  ["garis-samudra", "Garis Samudra", "Gradien biru toska dengan pita garis putih terpilin di sudut. Bersih dan modern.", "dark", ["#0b4562", "#1f9bb8", "#ffffff"]],
  ["salib-merpati", "Salib & Merpati", "Langit putih ke biru dengan salib bercahaya dan merpati. Untuk Pentakosta dan doa.", "dark", ["#c8cff0", "#4553ad", "#ffffff"]],
  ["bintang-ungu", "Bintang Betlehem", "Langit ungu, bintang besar bersinar, dan kandang di bukit. Untuk ibadah Natal.", "dark", ["#24094f", "#8457d1", "#ffffff"]],
  ["malam-majus", "Malam Majus", "Malam biru berbintang dengan orang Majus berunta menuju bintang. Untuk Natal dan Epifani.", "dark", ["#06204f", "#1a63b8", "#e8f4ff"], true],
  ["fajar-natal", "Fajar Natal", "Cahaya fajar keemasan di atas kandang, gembala, dan rombongan Majus. Untuk Natal.", "dark", ["#3d4f9c", "#c48aa0", "#f59b5c"]],
  ["nada-pujian", "Nada Pujian", "Biru cerah dengan salib bercahaya dan not balok di kiri. Untuk ibadah pujian dan paduan suara.", "dark", ["#2f6fd6", "#5c97ea", "#ffffff"]],
  ["kertas-sobek", "Kertas Sobek", "Langit berawan, tepi kertas sobek, dan padang rumput dengan judul huruf tulisan tangan.", "dark", ["#3f86c6", "#5b6b2c", "#fff4dc"]],
  ["langit-injil", "Langit Injil", "Langit biru, salib kayu di atas batu, dan judul besar bergradasi biru. Tegas untuk tema bulanan.", "dark", ["#0f4fb3", "#79b7f2", "#7a4a28"]],
  ["salib-awan", "Salib di Atas Awan", "Langit cerah, lautan awan, dan salib batu di atas bukit hijau. Untuk Paskah dan Kenaikan.", "dark", ["#1666c9", "#7fc0f5", "#56a03b"]],
], 0.62, 0.6).map((t) => ({ ...t, titleCharWidth: GALERI_TITLE[t.id] ?? t.titleCharWidth }));

/**
 * Video Loop (src/themes-sinema.css): gambar latar dibuat dengan Canva lalu
 * digerakkan dengan CSS (zoom/geser pelan, cahaya, kabut, partikel).
 */
const SINEMA = extra("sinema", [
  ["sinema-sutra", "Gelombang Sutra", "Pita cahaya biru toska yang mengalir dengan butiran berkilau. Tenang dan modern untuk lagu penyembahan.", "dark", ["#04142b", "#0e6fa8", "#8fe3ff"], true],
  ["sinema-nebula", "Nebula", "Awan galaksi ungu dengan bintang berkelip dan cahaya berdenyut. Megah untuk pujian malam.", "dark", ["#0b0a2e", "#5b2bb5", "#e3b8ff"], true],
  ["sinema-garis-emas", "Garis Emas", "Lengkung cahaya emas di atas hitam dengan kilau yang berputar. Mewah untuk ibadah raya.", "dark", ["#050403", "#5a3a0c", "#ffc35c"], true],
  ["sinema-kabut", "Kabut Panggung", "Sorot cahaya dari atas, kabut yang berarak, dan debu cahaya. Suasana konser untuk ibadah pemuda.", "dark", ["#0a1526", "#3c5f8c", "#cfe4ff"], true],
  ["sinema-kristal", "Kristal", "Bingkai kristal hijau zamrud dengan kilatan cahaya. Segar dan berkelas.", "dark", ["#03201c", "#0e7a5e", "#7dffd4"], true],
  ["vl-aqua", "Aqua Cahaya", "Gradasi toska ke biru dengan cahaya dari atas, gelembung yang naik, dan butiran berkilau. Tenang untuk doa.", "dark", ["#1fc6d6", "#0f6fb3", "#122d8f"], true],
]);

/** Video Loop bernuansa Kristen: salib, merpati, kaca patri, kubur kosong, Alkitab, dan salib di langit. */
const ROHANI = extra("rohani", [
  ["rohani-salib-fajar", "Salib Fajar", "Salib di atas bukit saat matahari terbit dengan sinar yang berputar pelan dan kabut. Untuk Paskah dan ibadah pagi.", "dark", ["#3a2a3e", "#e8894a", "#ffd88a"], true],
  ["rohani-merpati", "Merpati Kudus", "Merpati bercahaya dengan sinar surgawi dan butiran cahaya yang turun. Untuk Pentakosta dan doa.", "dark", ["#0b3a7a", "#3f86d6", "#ffffff"], true],
  ["rohani-kaca-patri", "Kaca Patri", "Jendela kaca patri bersalib dengan cahaya yang berdenyut. Agung untuk ibadah raya dan Perjamuan.", "dark", ["#120a08", "#8e2a1e", "#ffd27a"], true],
  ["rohani-kubur-kosong", "Kubur Kosong", "Kubur yang terbuka dengan cahaya dari dalam dan kabut pagi. Untuk Paskah dan kebangkitan.", "dark", ["#3a2c22", "#d9a25c", "#ffe2a0"], true],
  ["rohani-firman", "Firman Bercahaya", "Alkitab terbuka yang memancarkan cahaya keemasan dan partikel yang naik. Untuk pembacaan Firman dan khotbah.", "dark", ["#0d0905", "#5a3a14", "#ffd27a"], true],
  ["rohani-salib-cahaya", "Salib Bercahaya", "Salib cahaya di langit biru toska dengan sinar yang berputar dan berkas cahaya yang mengalir. Cerah untuk pujian.", "dark", ["#0a6f8f", "#4fd2e6", "#ffffff"], true],
  ["rohani-salib-awan", "Salib di Atas Awan", "Salib bersinar di atas lautan awan dengan sinar surgawi dan awan yang berarak. Untuk ibadah raya dan Kenaikan.", "dark", ["#14366e", "#8fb4e0", "#fff0c2"], true],
  ["rohani-bukit-salib", "Bukit Salib", "Salib di bukit hijau di atas awan, sinar matahari yang berputar, dan awan yang bergerak. Damai untuk ibadah pagi.", "dark", ["#1d6fd1", "#8cc4ff", "#7fbf4a"], true],
]);

export const THEMES: readonly Theme[] = [
  ...CLASSIC.map((t) => ({ ...t, group: "klasik" as const })),
  ...MODERN,
  ...SINEMA,
  ...ROHANI,
  ...GALERI,
  ...PATTERN,
  ...LOOP,
  ...CHRISTMAS,
  ...NEW_YEAR,
];

export const DEFAULT_THEME_ID = "samudra";

/** Latar hitam polos: pengganti Tema Saya yang tidak ada (mis. ibadah dari komputer lain). */
export const BLACK_THEME_ID = "hitam";

/** Tema bawaan operator, dipakai untuk lagu/Alkitab di luar susunan ibadah. */
export const THEME_KEY = "presenter.themeId";

export function themeById(id: string | null | undefined): Theme {
  return (
    THEMES.find((t) => t.id === id) ??
    customDefs.find((t) => t.id === id) ??
    // Tema Saya yang tidak ada di komputer ini (dihapus, atau ibadah dari file .rwp): latar hitam.
    (id?.startsWith("saya-") ? THEMES.find((t) => t.id === BLACK_THEME_ID) : undefined) ??
    THEMES.find((t) => t.id === DEFAULT_THEME_ID)!
  );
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
