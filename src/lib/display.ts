// Pengaturan tampilan yang berlaku di semua jendela (operator, proyektor,
// panggung): rasio slide, huruf bawaan, ukuran minimum, dan gaya pesan.

import { setDefaultDesign } from "./slideDesign";
import type { AspectRatio, Corner, LogoSize, MinFontSize, Settings } from "./settings";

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
  /** Ukuran huruf seragam (cqh); 0 = mode otomatis. */
  uniformFont: 0,
  messageSpeed: 1,
  clock24: true,
  outline: "",
  outlineWidth: 5,
  logoCorner: "top-right" as Corner,
  clockCorner: "top-left" as Corner,
  logoScreen: { background: "theme", size: "large", showName: false, caption: "", text: "", style: null, color: "#0b1a33" } as LogoScreen,
};

export interface LogoScreen {
  background: Settings["logoBackground"];
  size: LogoSize;
  showName: boolean;
  caption: string;
  /** Teks bebas; "" = nama gereja + teks tambahan. */
  text: string;
  style: import("./types").SlideStyle | null;
  /** Warna latar bila `background` = "color". */
  color: string;
}

/** Tampilan layar logo (tombol L) dari pengaturan. */
export function logoScreen(): LogoScreen {
  return current.logoScreen;
}

/** Pojok tempat logo dan jam props diletakkan (pengaturan). */
export function propCorners(): { logo: Corner; clock: Corner } {
  return { logo: current.logoCorner, clock: current.clockCorner };
}

/** Jam props sesuai pengaturan (24 jam atau 12 jam dengan AM/PM). */
export function formatClock(date: Date): string {
  const m = String(date.getMinutes()).padStart(2, "0");
  if (current.clock24) return `${String(date.getHours()).padStart(2, "0")}:${m}`;
  const h = date.getHours() % 12 || 12;
  return `${h}:${m} ${date.getHours() < 12 ? "AM" : "PM"}`;
}

/** Lebar slide dalam cqh (tinggi = 100cqh). */
export function slideWidth(): number {
  return 100 * current.ratio;
}

/** Huruf bawaan dari pengaturan ("" = huruf tema). */
/**
 * Garis tepi huruf yang berlaku: gaya butir lebih dulu, lalu pengaturan.
 * Nilai CSS untuk -webkit-text-stroke, atau null bila tanpa garis tepi.
 */
type OutlineStyle = { outline?: string | null; outlineWidth?: number | null } | null | undefined;

/** Warna dan tebal (persen ukuran huruf) garis tepi yang berlaku, atau null. */
export function effectiveOutline(style: OutlineStyle): { color: string; width: number } | null {
  const color = style?.outline === "none" ? "" : style?.outline || current.outline;
  if (!color) return null;
  return { color, width: style?.outlineWidth ?? current.outlineWidth };
}

export function textOutlineCss(style: OutlineStyle): string | null {
  const o = effectiveOutline(style);
  // Digambar di belakang huruf (paint-order), jadi hanya separuh yang terlihat: dikali dua.
  return o ? `${((o.width * 2) / 100).toFixed(3)}em ${o.color}` : null;
}

export function defaultSlideFont(): string {
  return current.slideFont;
}

export function minFontCqh(): number {
  return current.minFont;
}

/** Ukuran huruf seragam untuk semua slide isi (cqh); 0 = mode otomatis. */
export function uniformFontCqh(): number {
  return current.uniformFont;
}

/** Durasi gulir pesan sebanding dengan panjangnya, agar kecepatan baca tetap. */
export function messageDuration(message: string): string {
  return `${Math.max(6, Math.round(message.length * 0.28 * current.messageSpeed))}s`;
}

const SPEED = { slow: 1.6, normal: 1, fast: 0.6 };
const MESSAGE_HEIGHT = { small: 6.5, medium: 9, large: 12 };
const PROP_HEIGHT = { small: 6, medium: 8.5, large: 11.5 };

/**
 * Menerapkan pengaturan tampilan pada dokumen jendela ini. Dipanggil saat
 * render (idempoten) agar ukuran teks yang dihitung sudah memakai rasio baru.
 */
export function applyDisplay(settings: Settings): void {
  current.ratio = aspectValue(settings.aspectRatio);
  current.slideFont = fontByName(settings.slideFont) ? settings.slideFont : "";
  current.minFont = MIN_FONT_CQH[settings.minFontSize];
  current.uniformFont = settings.fontMode === "uniform" ? settings.uniformFontSize : 0;
  current.messageSpeed = SPEED[settings.messageSpeed];
  current.clock24 = settings.clockFormat === "24";
  current.outline = settings.textOutline;
  current.outlineWidth = settings.textOutlineWidth;
  current.logoCorner = settings.propLogoCorner;
  current.clockCorner = settings.propClockCorner;
  current.logoScreen = {
    background: settings.logoBackground,
    size: settings.logoSize,
    showName: settings.logoShowName,
    caption: settings.logoCaption.trim(),
    text: settings.logoText.trim(),
    style: settings.logoStyle,
    color: settings.logoBackgroundColor,
  };
  setDefaultDesign(settings.slideDesign);
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const [w, h] = settings.aspectRatio.split(":");
  root.style.setProperty("--slide-aspect", `${w} / ${h}`);
  root.style.setProperty("--slide-ratio", current.ratio.toFixed(4));
  root.style.setProperty("--message-height", `${MESSAGE_HEIGHT[settings.messageSize]}cqh`);
  root.style.setProperty("--prop-height", `${PROP_HEIGHT[settings.propSize]}cqh`);
  root.dataset.propLogo = settings.propLogoCorner;
  root.dataset.propClock = settings.propClockCorner;
  root.dataset.messageStyle = settings.messageStyle;
  root.dataset.messagePosition = settings.messagePosition;
  root.dataset.messageMotion = settings.messageMotion;
}
