// Pilihan transisi tayangan: efek teks (slide berganti di latar yang sama)
// dan efek adegan (latar, tema, sampul/isi, atau mode Logo/Hitam berganti).

import { resolveDesign, resolveTemplate } from "./slideDesign";
import { locale, t } from "./i18n";

export const TEXT_EFFECTS = ["none", "fade", "rise", "drop", "zoom", "blur", "slide", "wipe"] as const;
export type TextEffect = (typeof TEXT_EFFECTS)[number];

export const SCENE_EFFECTS = ["none", "fade", "dip", "zoom", "slide", "up", "blur"] as const;
export type SceneEffect = (typeof SCENE_EFFECTS)[number];

export const TEXT_EFFECT_LABEL: Record<TextEffect, string> = {
  none: "Langsung (tanpa efek)",
  fade: "Pudar halus",
  rise: "Naik dari bawah",
  drop: "Turun dari atas",
  zoom: "Membesar",
  blur: "Fokus (dari kabur)",
  slide: "Geser dari kanan",
  wipe: "Sapuan kiri ke kanan",
};

export const SCENE_EFFECT_LABEL: Record<SceneEffect, string> = {
  none: "Potong langsung",
  fade: "Pudar silang",
  dip: "Lewat hitam",
  zoom: "Pudar dan perbesar",
  slide: "Geser ke kiri",
  up: "Geser ke atas",
  blur: "Kabur",
};

export const MIN_MS = 100;
export const MAX_MS = 2500;

export function parseTextEffect(raw: string | undefined, fallback: TextEffect): TextEffect {
  return (TEXT_EFFECTS as readonly string[]).includes(raw ?? "") ? (raw as TextEffect) : fallback;
}

export function parseSceneEffect(raw: string | undefined, fallback: SceneEffect): SceneEffect {
  return (SCENE_EFFECTS as readonly string[]).includes(raw ?? "") ? (raw as SceneEffect) : fallback;
}

export function parseMs(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  if (raw === undefined || raw === "" || !Number.isFinite(n)) return fallback;
  return Math.round(Math.min(MAX_MS, Math.max(MIN_MS, n)));
}

/** "0,4 dtk" / "0.4 s" */
export function formatMs(ms: number): string {
  return t("{n} dtk", { n: (ms / 1000).toLocaleString(locale(), { maximumFractionDigits: 2 }) });
}

function mediaKey(media: import("./types").LiveMedia | null | undefined): string {
  return media ? `${media.src}~${media.dim}~${media.fit ?? "cover"}` : "";
}

/**
 * Kunci adegan tayangan: sama selama hanya teks yang berganti (efek teks),
 * berbeda bila latar, tema, bagian (sampul/isi/penutup), atau mode berganti
 * (efek adegan).
 */
export function liveSceneKey(state: import("./types").LiveState, defaultTheme: string): string {
  const { mode, slide, countdown } = state;
  if (mode === "black") return "black";
  if (mode === "logo") return "logo";
  if (mode === "countdown" && countdown) {
    return `countdown|${countdown.theme ?? defaultTheme}|${mediaKey(countdown.background)}`;
  }
  const show = mode === "clear" ? "clear" : "show";
  // Template mengganti latar: hanya pergantian template (atau warnanya) yang memakai efek adegan.
  const template = slide ? resolveTemplate(resolveDesign(slide.style, slide.layer).template, slide) : null;
  if (template) return `${show}|${template.def.id}|${template.plain}|${JSON.stringify(template.colors)}`;
  return `${show}|${slide?.theme ?? defaultTheme}|${slide?.layout ?? "content"}|${mediaKey(slide?.background)}`;
}
