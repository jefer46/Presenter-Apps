// Template slide (khotbah, puji-pujian, penutup, sampul, pembacaan Alkitab).
// Tiap template adalah gambar vektor di kanvas 1920×1080 (sama dengan desain
// di Canva) dan kotak isian teks. Semua warna memakai nama bagian ("slot"),
// sehingga warna bentuk maupun teks bisa diganti tanpa mengubah gambarnya.

export type TemplateGroup = "sermon" | "praise" | "closing" | "cover" | "reading";

export const TEMPLATE_GROUPS: [TemplateGroup, string][] = [
  ["sermon", "Khotbah"],
  ["praise", "Puji-pujian"],
  ["closing", "Penutup"],
  ["cover", "Sampul"],
  ["reading", "Pembacaan Alkitab"],
];

/** Bagian berwarna: bentuk ("bg", "c1"–"c4") dan teks ("title", "text", "label"). */
export type Slot = "bg" | "c1" | "c2" | "c3" | "c4" | "title" | "text" | "label";

export const SLOT_LABEL: Record<Slot, string> = {
  bg: "Latar",
  c1: "Elemen 1",
  c2: "Elemen 2",
  c3: "Elemen 3",
  c4: "Elemen 4",
  title: "Judul",
  text: "Teks",
  label: "Label",
};

/** Bentuk: kotak, lingkaran, cincin, garis, atau path; angka dalam piksel 1920×1080. */
export type Art =
  | { k: "r"; s: Slot; x: number; y: number; w: number; h: number; rx?: number; o?: number }
  | { k: "c"; s: Slot; x: number; y: number; r: number; o?: number }
  | { k: "o"; s: Slot; x: number; y: number; r: number; t: number; o?: number }
  | { k: "p"; s: Slot; d: string; t?: number; o?: number };

/** Isian teks yang dikenali dari tulisan slide. */
export type FieldKey = "heading" | "reference" | "theme" | "preacher" | "subtitle" | "version" | "kicker" | "title" | "caption";

export interface TemplateField {
  /** Isian yang ditampilkan; `lit` = tulisan tetap yang muncul hanya bila isiannya ada. */
  f: FieldKey;
  lit?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Ukuran huruf terbesar (persen tinggi slide). */
  size: number;
  s: Slot;
  font?: string;
  weight?: number;
  italic?: boolean;
  align?: "left" | "center" | "right";
  valign?: "top" | "middle" | "bottom";
  upper?: boolean;
  /** Jarak huruf (em) dan jarak baris. */
  ls?: number;
  lh?: number;
}

export interface SlideTemplate {
  id: string;
  group: TemplateGroup;
  name: string;
  /** Warna latar untuk teks panjang bila tulisan template berada di atas bentuk, bukan di latar. */
  page?: Slot;
  /** Huruf isi (ayat, liturgi) bila slide memuat teks panjang. */
  font: string;
  colors: Partial<Record<Slot, string>> & { bg: string; c1: string; title: string; text: string; label: string };
  art: Art[];
  fields: TemplateField[];
}

const r = (s: Slot, x: number, y: number, w: number, h: number, rx = 0, o?: number): Art => ({ k: "r", s, x, y, w, h, rx, o });
const c = (s: Slot, x: number, y: number, rad: number, o?: number): Art => ({ k: "c", s, x, y, r: rad, o });
const ring = (s: Slot, x: number, y: number, rad: number, t: number, o?: number): Art => ({ k: "o", s, x, y, r: rad, t, o });
const p = (s: Slot, d: string, o?: number): Art => ({ k: "p", s, d, o });
const line = (s: Slot, d: string, t: number, o?: number): Art => ({ k: "p", s, d, t, o });
const field = (f: FieldKey, x: number, y: number, w: number, h: number, size: number, s: Slot, more: Partial<TemplateField> = {}): TemplateField => ({
  f, x, y, w, h, size, s, ...more,
});

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const n1 = (v: number) => Math.round(v * 10) / 10;

const BOLD = { weight: 800 } as const;
const CENTER = { align: "center" } as const;
const SMALLCAPS = { upper: true, ls: 0.16, weight: 600 } as const;

/** Tinggi batang gelombang suara (px). */
const WAVE = [90, 150, 240, 180, 330, 430, 300, 210, 380, 520, 400, 270, 180, 300, 450, 560, 420, 310, 220, 360, 480, 340, 230, 160, 280, 200, 120, 80];

const SUN_RAYS = range(13).map((i) => {
  const a = Math.PI + (Math.PI * (i + 0.18)) / 13;
  const b = Math.PI + (Math.PI * (i + 0.82)) / 13;
  const at = (ang: number) => `${n1(960 + 1500 * Math.cos(ang))} ${n1(1080 + 1500 * Math.sin(ang))}`;
  return p("c1", `M960 1080L${at(a)}L${at(b)}Z`, 0.5);
});

const QUARTER = (x: number, y: number, size: number, corner: "tl" | "tr" | "bl" | "br"): string => {
  const e = size;
  if (corner === "tl") return `M${x} ${y}H${x + e}A${e} ${e} 0 0 1 ${x} ${y + e}Z`;
  if (corner === "tr") return `M${x + e} ${y}V${y + e}A${e} ${e} 0 0 1 ${x} ${y}Z`;
  if (corner === "bl") return `M${x} ${y + e}V${y}A${e} ${e} 0 0 1 ${x + e} ${y + e}Z`;
  return `M${x + e} ${y + e}H${x}A${e} ${e} 0 0 1 ${x + e} ${y}Z`;
};

const ARCH = (x: number, y: number, w: number, bottom: number) => `M${x} ${bottom}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${bottom}Z`;
const LEAF = (x: number, y: number, dx: number, dy: number, bend: number) => {
  const mx = x + dx / 2;
  const my = y + dy / 2;
  return `M${x} ${y}Q${n1(mx - dy * bend)} ${n1(my + dx * bend)} ${x + dx} ${y + dy}Q${n1(mx + dy * bend)} ${n1(my - dx * bend)} ${x} ${y}Z`;
};

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  // ---------- Khotbah ----------
  {
    id: "khotbah-mimbar",
    group: "sermon",
    name: "Mimbar",
    font: "Montserrat",
    colors: { bg: "#f6f1e7", c1: "#14304f", c2: "#e2a13b", c3: "#21507f", title: "#14304f", text: "#3c4653", label: "#ffffff" },
    art: [
      r("c1", 0, 0, 690, 1080),
      p("c3", "M0 1080V620A460 460 0 0 1 460 1080Z"),
      p("c2", "M0 1080V850A230 230 0 0 1 230 1080Z"),
      r("c2", 690, 0, 16, 1080),
      r("c2", 800, 352, 120, 12),
    ],
    fields: [
      field("heading", 5, 9, 29, 16, 9, "label", { ...BOLD, upper: true, valign: "top" }),
      field("preacher", 5, 32, 28, 5, 3, "label", { lit: "Pelayan Firman", ...SMALLCAPS, valign: "top" }),
      field("preacher", 5, 38, 28, 16, 4.4, "label", { weight: 600, valign: "top" }),
      field("reference", 41.7, 17, 54, 12, 5.6, "text", { weight: 600, valign: "bottom" }),
      field("theme", 41.7, 38, 54, 50, 11.5, "title", { ...BOLD, valign: "top", lh: 1.12 }),
    ],
  },
  {
    id: "khotbah-sorot",
    group: "sermon",
    name: "Sorot",
    font: "Space Grotesk",
    colors: { bg: "#0d1020", c1: "#5b5bf0", c2: "#8f7bff", c3: "#ffb84d", title: "#ffffff", text: "#c9cdf2", label: "#ffb84d" },
    art: [
      p("c1", "M1920 0H1180L620 1080H1920Z", 0.34),
      p("c1", "M1920 0H1480L1060 1080H1920Z", 0.55),
      p("c2", "M1920 0H1750L1500 1080H1920Z"),
      r("c3", 120, 880, 200, 10),
    ],
    fields: [
      field("heading", 6.25, 9, 50, 8, 4, "label", { ...SMALLCAPS, weight: 700, ls: 0.3 }),
      field("theme", 6.25, 20, 62, 46, 12.5, "title", { weight: 700, valign: "middle", lh: 1.08 }),
      field("reference", 6.25, 67, 60, 10, 5.4, "text", { weight: 600 }),
      field("preacher", 6.25, 85, 60, 8, 4.2, "text", { weight: 500 }),
    ],
  },
  {
    id: "khotbah-bingkai",
    group: "sermon",
    name: "Bingkai",
    font: "Lora",
    colors: { bg: "#123c35", c1: "#1c574c", c2: "#d9b36a", title: "#fbf5e6", text: "#d5e3da", label: "#d9b36a" },
    art: [
      p("c1", QUARTER(0, 0, 420, "tl")),
      p("c1", QUARTER(1500, 660, 420, "br")),
      line("c2", "M70 250V70H250M1670 70H1850V250M1850 830V1010H1670M250 1010H70V830", 8),
      r("c2", 890, 312, 140, 6),
      r("c2", 890, 776, 140, 6),
    ],
    fields: [
      field("heading", 15, 12, 70, 9, 4.4, "label", { ...CENTER, ...SMALLCAPS, ls: 0.34 }),
      field("reference", 15, 20, 70, 8, 4.6, "text", { ...CENTER, italic: true, weight: 500 }),
      field("theme", 12, 31, 76, 39, 12, "title", { ...CENTER, font: "DM Serif Display", weight: 400, lh: 1.12 }),
      field("preacher", 15, 75, 70, 9, 4.6, "text", { ...CENTER, weight: 600 }),
    ],
  },
  {
    id: "khotbah-ombak",
    group: "sermon",
    name: "Ombak",
    font: "Poppins",
    colors: { bg: "#fdf8f3", c1: "#f3c9a8", c2: "#e9835b", c3: "#8f2f3f", title: "#4a1626", text: "#8f2f3f", label: "#ffffff" },
    art: [
      c("c1", 1590, 250, 190),
      p("c1", "M0 690C320 560 620 620 960 720S1600 820 1920 640V1080H0Z"),
      p("c2", "M0 800C360 690 640 760 980 840S1620 900 1920 760V1080H0Z"),
      p("c3", "M0 930C380 840 700 880 1040 940S1660 980 1920 900V1080H0Z"),
    ],
    fields: [
      field("heading", 6.25, 9, 60, 8, 4, "text", { ...SMALLCAPS, weight: 700, ls: 0.24 }),
      field("theme", 6.25, 17, 66, 28, 11, "title", { weight: 700, valign: "top", lh: 1.1 }),
      field("reference", 6.25, 45.5, 50, 7, 5, "text", { weight: 600 }),
      field("preacher", 6.25, 88.5, 70, 8, 4.2, "label", { weight: 600 }),
    ],
  },
  {
    id: "khotbah-kutip",
    group: "sermon",
    name: "Kutip",
    font: "Outfit",
    colors: { bg: "#ffcf4a", c1: "#1b1b1f", c2: "#ffffff", c3: "#f5a300", title: "#1b1b1f", text: "#3a3526", label: "#ffffff" },
    art: [
      c("c3", 1740, 160, 430),
      c("c2", 1740, 160, 250),
      c("c1", 1740, 160, 96),
      p("c1", "M120 330V200Q120 110 230 96V150Q184 160 184 206H232V330ZM262 330V200Q262 110 372 96V150Q326 160 326 206H374V330Z"),
      r("c1", 0, 920, 1920, 160),
    ],
    fields: [
      field("theme", 6.25, 34, 66, 38, 11.5, "title", { weight: 700, valign: "top", lh: 1.08 }),
      field("reference", 6.25, 73.5, 66, 9, 5.2, "text", { weight: 600 }),
      field("heading", 6.25, 87, 40, 11, 5, "label", { ...SMALLCAPS, weight: 700, ls: 0.2 }),
      field("preacher", 48, 87, 46, 11, 4.4, "label", { weight: 500, align: "right" }),
    ],
  },
  // ---------- Puji-pujian ----------
  {
    id: "pujian-gelombang",
    group: "praise",
    name: "Gelombang",
    font: "Montserrat",
    colors: { bg: "#1a0b2e", c1: "#ff5d8f", c2: "#ffb35c", title: "#ffffff", text: "#f3cfe0", label: "#ffb35c" },
    art: WAVE.map((h, i) => r(i % 2 ? "c2" : "c1", 62 + i * 65, 1080 - h, 38, h + 30, 19)),
    fields: [
      field("heading", 6, 13, 88, 24, 17, "title", { ...CENTER, ...BOLD }),
      field("subtitle", 10, 37, 80, 8, 4.8, "text", { ...CENTER, ...SMALLCAPS, ls: 0.24 }),
    ],
  },
  {
    id: "pujian-piringan",
    group: "praise",
    name: "Piringan",
    font: "Outfit",
    colors: { bg: "#f4ede4", c1: "#1d1d22", c2: "#e4572e", c3: "#f4ede4", title: "#1d1d22", text: "#5a5148", label: "#e4572e" },
    art: [
      r("c2", 0, 0, 40, 1080),
      c("c1", 1540, 540, 560),
      ...[490, 430, 370, 310].map((rad) => ring("c3", 1540, 540, rad, 3, 0.28)),
      c("c2", 1540, 540, 210),
      c("c3", 1540, 540, 34),
    ],
    fields: [
      field("heading", 6.25, 24, 42, 42, 15, "title", { weight: 700, valign: "bottom", lh: 0.98 }),
      field("subtitle", 6.25, 69, 42, 14, 5.2, "text", { weight: 500, valign: "top" }),
    ],
  },
  {
    id: "pujian-fajar",
    group: "praise",
    name: "Fajar",
    font: "Poppins",
    colors: { bg: "#ff8a3d", c1: "#ffb054", c2: "#ffe08a", c3: "#d8432f", title: "#ffffff", text: "#5a1a12", label: "#5a1a12" },
    art: [...SUN_RAYS, c("c2", 960, 1080, 400), c("c3", 960, 1080, 290)],
    fields: [
      field("heading", 6, 16, 88, 28, 18, "title", { ...CENTER, weight: 700 }),
      field("subtitle", 15, 45, 70, 9, 5, "text", { ...CENTER, ...SMALLCAPS, ls: 0.16, weight: 700 }),
    ],
  },
  {
    id: "pujian-nada",
    group: "praise",
    name: "Nada",
    font: "Lora",
    colors: { bg: "#0f3d4c", c1: "#2c7486", c2: "#f2c14e", title: "#ffffff", text: "#cfe6ea", label: "#f2c14e" },
    art: [
      ...range(5).map((i) => line("c1", `M-20 ${700 + i * 44}C420 ${560 + i * 44} 820 ${900 + i * 44} 1240 ${760 + i * 44}S1740 ${600 + i * 44} 1940 ${680 + i * 44}`, 5)),
      p("c2", "M330 770A46 36 -18 1 1 304 738V500H330Z"),
      p("c2", "M1090 880A46 36 -18 1 1 1064 848V620L1230 580V828A46 36 -18 1 1 1204 796V660L1090 688Z"),
      p("c2", "M1640 790A46 36 -18 1 1 1614 758V520Q1650 590 1704 610V650Q1664 640 1640 612Z"),
    ],
    fields: [
      field("heading", 6, 12, 88, 24, 17, "title", { ...CENTER, font: "Playfair Display", weight: 700 }),
      field("subtitle", 12, 36, 76, 8, 5, "label", { ...CENTER, italic: true, weight: 500 }),
    ],
  },
  {
    id: "pujian-geometri",
    group: "praise",
    name: "Geometri",
    font: "Space Grotesk",
    colors: { bg: "#fbf7ef", c1: "#2346d8", c2: "#f0483e", c3: "#ffc53a", c4: "#111319", title: "#111319", text: "#4a4d57", label: "#2346d8" },
    art: [
      r("c1", 1110, 0, 270, 270), p("c3", QUARTER(1110, 0, 270, "bl")),
      r("c3", 1380, 0, 270, 270), c("c2", 1515, 135, 96),
      p("c2", QUARTER(1650, 0, 270, "tl")),
      p("c2", QUARTER(1110, 270, 270, "br")),
      r("c4", 1380, 270, 270, 270), p("c1", QUARTER(1380, 270, 270, "tr")),
      r("c1", 1650, 270, 270, 270), c("c3", 1785, 405, 96),
      r("c3", 1110, 540, 270, 270), p("c4", QUARTER(1110, 540, 270, "tr")),
      p("c1", QUARTER(1380, 540, 270, "bl")),
      r("c2", 1650, 540, 270, 270), p("c3", QUARTER(1650, 540, 270, "br")),
      r("c4", 1110, 810, 270, 270), c("c2", 1245, 945, 96),
      r("c2", 1380, 810, 270, 270), p("c3", QUARTER(1380, 810, 270, "tl")),
      p("c4", QUARTER(1650, 810, 270, "br")),
    ],
    fields: [
      field("heading", 5, 22, 48, 44, 15, "title", { weight: 700, valign: "bottom", lh: 1 }),
      field("subtitle", 5, 69, 48, 14, 5.2, "label", { weight: 600, valign: "top" }),
    ],
  },
  // ---------- Penutup ----------
  {
    id: "penutup-senja",
    group: "closing",
    name: "Senja",
    font: "Poppins",
    colors: { bg: "#f9b384", c1: "#fff0cf", c2: "#e2725b", c3: "#8c3b53", c4: "#3a1d3f", title: "#3a1d3f", text: "#5b2a45", label: "#8c3b53" },
    art: [
      c("c1", 1610, 440, 200),
      p("c2", "M0 760L330 600L620 730L980 540L1330 740L1620 610L1920 740V1080H0Z"),
      p("c3", "M0 880L280 770L700 900L1120 720L1500 880L1920 780V1080H0Z"),
      p("c4", "M0 1000Q480 880 960 980T1920 940V1080H0Z"),
    ],
    fields: [
      field("kicker", 6.25, 9, 60, 7, 3.8, "label", { ...SMALLCAPS }),
      field("title", 6.25, 16, 64, 24, 13, "title", { weight: 700, lh: 1.05 }),
      field("subtitle", 6.25, 41, 56, 13, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 6.25, 91, 60, 6, 3.4, "bg", { weight: 500 }),
    ],
  },
  {
    id: "penutup-gerbang",
    group: "closing",
    name: "Gerbang",
    font: "Outfit",
    colors: { bg: "#17324d", c1: "#24507a", c2: "#3f7fae", c3: "#9cc9de", c4: "#fff3d6", title: "#ffffff", text: "#cfe0ee", label: "#9cc9de" },
    art: [
      p("c1", ARCH(1060, 110, 780, 1080)),
      p("c2", ARCH(1165, 250, 570, 1080)),
      p("c3", ARCH(1265, 390, 370, 1080)),
      p("c4", ARCH(1360, 530, 180, 1080)),
    ],
    fields: [
      field("kicker", 6.25, 17, 46, 7, 3.8, "label", { ...SMALLCAPS }),
      field("title", 6.25, 25, 46, 36, 13, "title", { weight: 700, lh: 1.04 }),
      field("subtitle", 6.25, 63, 44, 18, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 6.25, 86, 46, 6, 3.4, "label", { weight: 500 }),
    ],
  },
  {
    id: "penutup-daun",
    group: "closing",
    name: "Daun",
    font: "Lora",
    colors: { bg: "#f5f2e8", c1: "#5d7f5a", c2: "#9db58a", c3: "#d8a25e", title: "#2f4632", text: "#56634f", label: "#a06d2c" },
    art: [
      line("c1", "M-20 1100Q220 820 330 480", 8),
      p("c1", LEAF(70, 980, -30, -330, 0.32)),
      p("c2", LEAF(150, 880, 330, -90, 0.3)),
      p("c1", LEAF(225, 740, -170, -270, 0.3)),
      p("c2", LEAF(282, 630, 250, -190, 0.3)),
      p("c1", LEAF(330, 490, 20, -260, 0.28)),
      line("c1", "M1940 -20Q1700 260 1590 600", 8),
      p("c1", LEAF(1850, 100, 30, 330, 0.32)),
      p("c2", LEAF(1770, 200, -330, 90, 0.3)),
      p("c1", LEAF(1695, 340, 170, 270, 0.3)),
      p("c2", LEAF(1638, 450, -250, 190, 0.3)),
      p("c1", LEAF(1590, 590, -20, 260, 0.28)),
      r("c3", 900, 690, 120, 6),
    ],
    fields: [
      field("kicker", 26, 23, 48, 7, 3.8, "label", { ...CENTER, ...SMALLCAPS }),
      field("title", 28.5, 31, 43, 30, 12, "title", { ...CENTER, font: "Playfair Display", weight: 700, lh: 1.08 }),
      field("subtitle", 27, 67, 46, 15, 4.6, "text", { ...CENTER, weight: 500, valign: "top" }),
      field("caption", 27, 86, 46, 6, 3.4, "text", { ...CENTER, weight: 500 }),
    ],
  },
  {
    id: "penutup-pita",
    group: "closing",
    name: "Pita",
    font: "Montserrat",
    colors: { bg: "#ffffff", c1: "#0b7a75", c2: "#19b5a5", c3: "#ffc857", c4: "#db3a34", title: "#10312f", text: "#47605e", label: "#0b7a75" },
    art: [
      p("c1", "M1920 220V500L1340 1080H1060Z"),
      p("c2", "M1920 500V700L1540 1080H1340Z"),
      p("c3", "M1920 700V860L1700 1080H1540Z"),
      p("c4", "M1920 860V1080H1700Z"),
      r("c1", 120, 120, 90, 14),
      r("c3", 226, 120, 40, 14),
    ],
    fields: [
      field("kicker", 6.25, 16, 60, 7, 3.8, "label", { ...SMALLCAPS, weight: 800 }),
      field("title", 6.25, 24, 62, 30, 13, "title", { ...BOLD, lh: 1.04 }),
      field("subtitle", 6.25, 56, 48, 20, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 6.25, 87, 45, 6, 3.4, "text", { weight: 500 }),
    ],
  },
  {
    id: "penutup-cahaya",
    group: "closing",
    name: "Cahaya",
    page: "c3",
    font: "Outfit",
    colors: { bg: "#3b1c6b", c1: "#5b2f9a", c2: "#8b55c9", c3: "#f7d8a8", title: "#3b1c6b", text: "#5b3a7e", label: "#8a4b00" },
    art: [c("c1", 960, 540, 900), c("c2", 960, 540, 700), c("c3", 960, 540, 510)],
    fields: [
      field("kicker", 32, 20, 36, 7, 3.6, "label", { ...CENTER, ...SMALLCAPS }),
      field("title", 27, 28, 46, 34, 12, "title", { ...CENTER, weight: 700, lh: 1.04 }),
      field("subtitle", 29, 63, 42, 15, 4.5, "text", { ...CENTER, weight: 500, valign: "top" }),
      field("caption", 35, 80, 30, 6, 3.2, "text", { ...CENTER, weight: 500 }),
    ],
  },
  // ---------- Sampul ----------
  {
    id: "sampul-salib",
    group: "cover",
    name: "Salib",
    font: "Montserrat",
    colors: { bg: "#101c33", c1: "#1d3157", c2: "#c8402f", c3: "#f2e6d0", title: "#ffffff", text: "#c7d2e6", label: "#f0b35b" },
    art: [
      r("c1", 1140, 0, 780, 1080),
      r("c2", 1480, 0, 130, 1080),
      r("c2", 1140, 330, 780, 130),
      r("c3", 1480, 330, 130, 130),
    ],
    fields: [
      field("kicker", 6.25, 14, 48, 8, 3.8, "label", { ...SMALLCAPS }),
      field("title", 6.25, 24, 50, 42, 13, "title", { ...BOLD, lh: 1.05 }),
      field("subtitle", 6.25, 68, 50, 14, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 6.25, 86, 50, 6, 3.6, "label", { weight: 600 }),
    ],
  },
  {
    id: "sampul-blok",
    group: "cover",
    name: "Blok Warna",
    font: "Space Grotesk",
    colors: { bg: "#f7f3ea", c1: "#ff6b4a", c2: "#14524a", c3: "#f6c343", c4: "#a9d5c5", title: "#14211f", text: "#43514e", label: "#14524a" },
    art: [
      r("c2", 0, 0, 480, 300), c("c3", 240, 300, 150),
      r("c1", 480, 0, 720, 150),
      r("c4", 1200, 0, 720, 300), p("c2", QUARTER(1620, 0, 300, "tr")),
      r("c3", 0, 930, 960, 150),
      r("c1", 1440, 780, 480, 300), c("c4", 1680, 780, 150),
      r("c2", 960, 930, 480, 150),
    ],
    fields: [
      field("kicker", 10, 30, 80, 7, 3.8, "label", { ...CENTER, ...SMALLCAPS, weight: 700 }),
      field("title", 15, 37, 70, 30, 13, "title", { ...CENTER, weight: 700, lh: 1.04 }),
      field("subtitle", 17, 68, 64, 10, 4.6, "text", { ...CENTER, weight: 500 }),
      field("caption", 24, 79, 50, 5.5, 3.6, "label", { ...CENTER, weight: 700 }),
    ],
  },
  {
    id: "sampul-jendela",
    group: "cover",
    name: "Jendela",
    font: "Lora",
    colors: { bg: "#f3e9dc", c1: "#f2b880", c2: "#fff6e0", c3: "#c8553d", c4: "#588b8b", title: "#3c2a21", text: "#6d5444", label: "#c8553d" },
    art: [
      p("c1", ARCH(1180, 90, 600, 990)),
      c("c2", 1480, 450, 130),
      p("c3", "M1180 720Q1340 580 1500 690T1780 640V990H1180Z"),
      p("c4", "M1180 850Q1330 760 1480 830T1780 790V990H1180Z"),
      line("c3", "M1140 1030V390A340 340 0 0 1 1820 390V1030", 6),
      r("c3", 120, 250, 100, 8),
    ],
    fields: [
      field("kicker", 6.25, 13, 48, 7, 3.8, "label", { ...SMALLCAPS }),
      field("title", 6.25, 27, 50, 40, 13, "title", { font: "DM Serif Display", weight: 400, lh: 1.06 }),
      field("subtitle", 6.25, 69, 48, 14, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 6.25, 86, 48, 6, 3.6, "text", { italic: true, weight: 500 }),
    ],
  },
  {
    id: "sampul-orbit",
    group: "cover",
    name: "Orbit",
    font: "Outfit",
    colors: { bg: "#06141f", c1: "#1a6a7c", c2: "#39c6b4", c3: "#ffd166", title: "#ffffff", text: "#b9d7dc", label: "#39c6b4" },
    art: [
      ring("c1", 960, 540, 480, 4),
      ring("c1", 960, 540, 660, 4, 0.7),
      ring("c1", 960, 540, 840, 4, 0.45),
      c("c3", 1434, 614, 30),
      c("c2", 372, 240, 46),
      c("c1", 1700, 148, 70),
      c("c2", 1620, 540, 16),
      c("c3", 520, 1034, 20),
      c("c1", 120, 560, 24),
    ],
    fields: [
      field("kicker", 20, 22, 60, 7, 3.8, "label", { ...CENTER, ...SMALLCAPS, ls: 0.28 }),
      field("title", 27, 30, 46, 34, 13, "title", { ...CENTER, weight: 700, lh: 1.04 }),
      field("subtitle", 24, 65, 52, 11, 4.8, "text", { ...CENTER, weight: 500, valign: "top" }),
      field("caption", 30, 79, 40, 6, 3.6, "label", { ...CENTER, weight: 600 }),
    ],
  },
  {
    id: "sampul-kaca",
    group: "cover",
    name: "Kaca Patri",
    font: "Poppins",
    colors: { bg: "#fffaf2", c1: "#2b59c3", c2: "#e94f64", c3: "#f9b233", c4: "#1f9e89", title: "#1c2340", text: "#525a75", label: "#2b59c3" },
    art: [
      p("c1", "M0 0H330L0 300Z"), p("c3", "M344 0H660L500 250Z"), p("c2", "M340 10L492 262L210 300L14 300Z"),
      p("c4", "M0 314H200L330 560L0 620Z"), p("c1", "M218 314L502 276L620 520L346 554Z"), p("c2", "M672 12L700 480L634 508L516 262Z"),
      p("c3", "M0 634L336 574L240 860L0 800Z"), p("c4", "M352 570L690 528L560 830Z"), p("c2", "M344 590L546 842L256 866Z"),
      p("c1", "M0 816L240 876L170 1080H0Z"), p("c3", "M256 880L556 856L480 1080H186Z"), p("c1", "M704 520L690 1080H496L572 840Z"),
    ],
    fields: [
      field("kicker", 42, 14, 53, 8, 3.8, "label", { ...SMALLCAPS, weight: 700 }),
      field("title", 42, 24, 53, 42, 12.5, "title", { weight: 700, lh: 1.05 }),
      field("subtitle", 42, 68, 52, 14, 4.8, "text", { weight: 500, valign: "top" }),
      field("caption", 42, 86, 52, 6, 3.6, "label", { weight: 600 }),
    ],
  },
  // ---------- Pembacaan Alkitab ----------
  {
    id: "alkitab-kitab",
    group: "reading",
    name: "Kitab Terbuka",
    font: "Lora",
    colors: { bg: "#1e3a34", c1: "#f4ead5", c2: "#d9c7a0", c3: "#c98b2e", title: "#ffffff", text: "#f0d9a8", label: "#d9c7a0" },
    art: [
      p("c3", "M300 1080V800Q640 720 960 830Q1280 720 1620 800V1080Z"),
      p("c1", "M350 1080V770Q660 680 950 800V1080Z"),
      p("c1", "M1570 1080V770Q1260 680 970 800V1080Z"),
      ...range(4).map((i) => line("c2", `M430 ${842 + i * 62}Q660 ${782 + i * 62} 880 ${866 + i * 62}`, 9)),
      ...range(4).map((i) => line("c2", `M1490 ${842 + i * 62}Q1260 ${782 + i * 62} 1040 ${866 + i * 62}`, 9)),
      p("c3", "M1380 735L1440 742V960L1410 925L1380 960Z"),
    ],
    fields: [
      field("heading", 8, 10, 84, 13, 7, "text", { ...CENTER, weight: 600 }),
      field("reference", 6, 23, 88, 26, 17, "title", { ...CENTER, font: "DM Serif Display", weight: 400, lh: 1.05 }),
      field("version", 30, 51, 40, 7, 3.8, "label", { ...CENTER, ...SMALLCAPS }),
    ],
  },
  {
    id: "alkitab-pembatas",
    group: "reading",
    name: "Pembatas",
    font: "Poppins",
    colors: { bg: "#e8ecf4", c1: "#ffffff", c2: "#d7263d", c3: "#b9c4dc", title: "#18213a", text: "#d7263d", label: "#5a6480" },
    art: [
      r("c3", 250, 170, 1500, 800, 24),
      r("c1", 210, 130, 1500, 800, 24),
      p("c2", "M330 90H480V560L405 490L330 560Z"),
      r("c3", 600, 715, 960, 8, 4),
      r("c3", 600, 765, 720, 8, 4),
    ],
    fields: [
      field("heading", 31, 18, 54, 12, 6, "text", { weight: 700 }),
      field("reference", 31, 31, 54, 30, 14, "title", { weight: 700, lh: 1.05 }),
      field("version", 31, 77, 40, 6, 3.6, "label", { ...SMALLCAPS }),
    ],
  },
  {
    id: "alkitab-gulungan",
    group: "reading",
    name: "Gulungan",
    page: "c1",
    font: "Lora",
    colors: { bg: "#5b2b1f", c1: "#f6e7c8", c2: "#e3c792", c3: "#a8612f", title: "#4a2117", text: "#8a4a22", label: "#8a4a22" },
    art: [
      r("c1", 260, 190, 1400, 700),
      r("c2", 260, 190, 60, 700), r("c2", 1600, 190, 60, 700),
      r("c3", 190, 90, 90, 900, 45), r("c3", 1640, 90, 90, 900, 45),
      r("c2", 180, 180, 110, 720, 18), r("c2", 1630, 180, 110, 720, 18),
      r("c3", 860, 410, 200, 6),
    ],
    fields: [
      field("heading", 20, 21, 60, 14, 6.4, "text", { ...CENTER, weight: 600 }),
      field("reference", 18, 40, 64, 30, 15, "title", { ...CENTER, font: "Playfair Display", weight: 700, lh: 1.08 }),
      field("version", 30, 72, 40, 6, 3.6, "label", { ...CENTER, ...SMALLCAPS }),
    ],
  },
  {
    id: "alkitab-sorotan",
    group: "reading",
    name: "Sorotan Ayat",
    font: "Inter",
    colors: { bg: "#ffffff", c1: "#ffe14d", c2: "#e3e7ee", c3: "#3454d1", title: "#12172b", text: "#3454d1", label: "#5f6880" },
    art: [
      r("c3", 0, 0, 1920, 26),
      ...[150, 230, 310, 390].map((y, i) => r("c2", 1160, y, [640, 560, 640, 420][i], 34, 17)),
      r("c1", 1130, 462, 700, 64, 12), r("c1", 1130, 542, 520, 64, 12),
      r("c3", 1160, 477, 640, 34, 17), r("c3", 1160, 557, 460, 34, 17),
      ...[637, 717, 797, 877].map((y, i) => r("c2", 1160, y, [600, 640, 540, 320][i], 34, 17)),
    ],
    fields: [
      field("heading", 6.25, 16, 50, 16, 6.4, "text", { ...BOLD, valign: "bottom" }),
      field("reference", 6.25, 34, 50, 36, 14, "title", { ...BOLD, valign: "top", lh: 1.05 }),
      field("version", 6.25, 80, 40, 6, 3.6, "label", { ...SMALLCAPS }),
    ],
  },
  {
    id: "alkitab-pelita",
    group: "reading",
    name: "Pelita",
    font: "Outfit",
    colors: { bg: "#13131c", c1: "#2a2140", c2: "#ff8f3f", c3: "#ffd97a", c4: "#8c6a4a", title: "#ffffff", text: "#ffd97a", label: "#b9b3cc" },
    art: [
      c("c1", 450, 470, 520, 0.55), c("c1", 450, 470, 370), c("c2", 450, 470, 230, 0.28),
      p("c2", "M450 220C560 360 600 440 600 520A150 150 0 0 1 300 520C300 440 340 360 450 220Z"),
      p("c3", "M450 400C505 470 525 510 525 555A75 75 0 0 1 375 555C375 510 395 470 450 400Z"),
      p("c4", "M210 730H690Q670 900 520 910H380Q230 900 210 730Z"),
      r("c4", 330, 930, 240, 30, 15),
    ],
    fields: [
      field("heading", 46, 21, 49, 14, 6.4, "text", { weight: 600, valign: "bottom" }),
      field("reference", 46, 37, 49, 34, 14.5, "title", { weight: 700, valign: "top", lh: 1.05 }),
      field("version", 46, 76, 40, 6, 3.6, "label", { ...SMALLCAPS }),
    ],
  },
];

export function templateById(id: string | null | undefined): SlideTemplate | null {
  return id ? SLIDE_TEMPLATES.find((x) => x.id === id) ?? null : null;
}

/** Bagian berwarna yang dipakai template, urut latar → elemen → teks. */
export function templateSlots(tpl: SlideTemplate): Slot[] {
  return (Object.keys(SLOT_LABEL) as Slot[]).filter((s) => s in tpl.colors);
}
