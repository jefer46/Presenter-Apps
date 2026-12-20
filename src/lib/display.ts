// Pengaturan tampilan yang berlaku di semua jendela (operator, proyektor,
// panggung): rasio slide, huruf bawaan, ukuran minimum, dan gaya pesan.

import type { AspectRatio, MinFontSize, Settings } from "./settings";

/** Huruf yang bisa dipilih: huruf tema yang dibundel (OFL) dan huruf umum Windows. */
export const SLIDE_FONTS: { name: string; family: string; charWidth: number }[] = [
  { name: "Montserrat", family: '"Montserrat", sans-serif', charWidth: 0.6 },
  { name: "Poppins", family: '"Poppins", sans-serif', charWidth: 0.6 },
  { name: "Inter", family: '"Inter", sans-serif', charWidth: 0.55 },
  { name: "Outfit", family: '"Outfit", sans-serif', charWidth: 0.53 },
  { name: "Space Grotesk", family: '"Space Grotesk", sans-serif', charWidth: 0.56 },
  { name: "Lora", family: '"Lora", serif', charWidth: 0.53 },
  { name: "Playfair Display", family: '"Playfair Display", serif', charWidth: 0.54 },
  { name: "DM Serif Display", family: '"DM Serif Display", serif', charWidth: 0.52 },
  { name: "Bebas Neue", family: '"Bebas Neue", sans-serif', charWidth: 0.4 },
  { name: "Arial", family: "Arial, Helvetica, sans-serif", charWidth: 0.55 },
  { name: "Segoe UI", family: '"Segoe UI", sans-serif', charWidth: 0.55 },
  { name: "Calibri", family: "Calibri, Carlito, sans-serif", charWidth: 0.5 },
  { name: "Verdana", family: "Verdana, sans-serif", charWidth: 0.62 },
  { name: "Tahoma", family: "Tahoma, sans-serif", charWidth: 0.56 },
  { name: "Georgia", family: "Georgia, serif", charWidth: 0.56 },
  { name: "Times New Roman", family: '"Times New Roman", Times, serif', charWidth: 0.5 },
];

export function fontByName(name: string | null | undefined) {
  return name ? SLIDE_FONTS.find((f) => f.name === name) ?? null : null;
}

export function aspectValue(ratio: AspectRatio): number {
  const [w, h] = ratio.split(":").map(Number);
  return w / h;
}

/** Tinggi huruf minimum (cqh, persen tinggi slide) sebelum teks dipecah. */
export const MIN_FONT_CQH: Record<MinFontSize, number> = { off: 0, small: 4.2, medium: 5.2, large: 6.4 };

const current = {
  ratio: 16 / 9,
  slideFont: "",
  minFont: MIN_FONT_CQH.medium,
  messageSpeed: 1,
};

/** Lebar slide dalam cqh (tinggi = 100cqh). */
export function slideWidth(): number {
  return 100 * current.ratio;
}

/** Huruf bawaan dari pengaturan ("" = huruf tema). */
export function defaultSlideFont(): string {
  return current.slideFont;
}

export function minFontCqh(): number {
  return current.minFont;
}

/** Durasi gulir pesan sebanding dengan panjangnya, agar kecepatan baca tetap. */
export function messageDuration(message: string): string {
  return `${Math.max(6, Math.round(message.length * 0.28 * current.messageSpeed))}s`;
}

const SPEED = { slow: 1.6, normal: 1, fast: 0.6 };
const MESSAGE_HEIGHT = { small: 6.5, medium: 9, large: 12 };

/**
 * Menerapkan pengaturan tampilan pada dokumen jendela ini. Dipanggil saat
 * render (idempoten) agar ukuran teks yang dihitung sudah memakai rasio baru.
 */
export function applyDisplay(settings: Settings): void {
  current.ratio = aspectValue(settings.aspectRatio);
  current.slideFont = fontByName(settings.slideFont) ? settings.slideFont : "";
  current.minFont = MIN_FONT_CQH[settings.minFontSize];
  current.messageSpeed = SPEED[settings.messageSpeed];
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const [w, h] = settings.aspectRatio.split(":");
  root.style.setProperty("--slide-aspect", `${w} / ${h}`);
  root.style.setProperty("--slide-ratio", current.ratio.toFixed(4));
  root.style.setProperty("--message-height", `${MESSAGE_HEIGHT[settings.messageSize]}cqh`);
  root.dataset.messageStyle = settings.messageStyle;
  root.dataset.messagePosition = settings.messagePosition;
  root.dataset.messageMotion = settings.messageMotion;
}
