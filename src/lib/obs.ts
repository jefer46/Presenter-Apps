// Tampilan OBS / live streaming: teks slide Live di pita bawah dengan latar
// transparan. OBS membuka halaman ini lewat Browser Source (src-tauri/src/bridge.rs).

import { splitRole, type RoleKind } from "./roles";
import { pagePlainText } from "./warta";
import type { LiveState } from "./types";

export interface ObsLook {
  /** Pita selebar layar, kotak mengikuti teks, atau teks tanpa kotak. */
  style: "bar" | "card" | "plain";
  position: "bottom" | "top";
  align: "left" | "center";
  /** Ukuran huruf terbesar, persen tinggi layar; mengecil sendiri bila teks panjang. */
  size: number;
  /** Jarak dari tepi, persen tinggi layar. */
  margin: number;
  boxColor: string;
  /** Kepekatan kotak, 0–100 persen. */
  boxOpacity: number;
  textColor: string;
  accentColor: string;
  /** Judul lagu dan referensi ayat ikut tampil. */
  title: boolean;
  /** Sampul dan penutup ikut tampil. */
  cover: boolean;
}

export const DEFAULT_OBS_LOOK: ObsLook = {
  style: "bar",
  position: "bottom",
  align: "center",
  size: 5.5,
  margin: 5,
  boxColor: "#0b1a33",
  boxOpacity: 78,
  textColor: "#ffffff",
  accentColor: "#f5c451",
  title: true,
  cover: true,
};

const HEX = /^#[0-9a-f]{6}$/i;

export function parseObsLook(raw: string | undefined): ObsLook {
  const d = DEFAULT_OBS_LOOK;
  let v: Record<string, unknown>;
  try {
    v = (JSON.parse(raw ?? "{}") ?? {}) as Record<string, unknown>;
  } catch {
    return d;
  }
  const pick = <T extends string>(x: unknown, all: readonly T[], fallback: T) => (all.includes(x as T) ? (x as T) : fallback);
  const num = (x: unknown, min: number, max: number, fallback: number) =>
    typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
  const color = (x: unknown, fallback: string) => (typeof x === "string" && HEX.test(x) ? x.toLowerCase() : fallback);
  const bool = (x: unknown, fallback: boolean) => (typeof x === "boolean" ? x : fallback);
  return {
    style: pick(v.style, ["bar", "card", "plain"], d.style),
    position: pick(v.position, ["bottom", "top"], d.position),
    align: pick(v.align, ["left", "center"], d.align),
    size: num(v.size, 3, 10, d.size),
    margin: num(v.margin, 0, 20, d.margin),
    boxColor: color(v.boxColor, d.boxColor),
    boxOpacity: num(v.boxOpacity, 0, 100, d.boxOpacity),
    textColor: color(v.textColor, d.textColor),
    accentColor: color(v.accentColor, d.accentColor),
    title: bool(v.title, d.title),
    cover: bool(v.cover, d.cover),
  };
}

export interface ObsLine {
  text: string;
  heading?: boolean;
  role?: { sign: string; kind: RoleKind };
}

export interface ObsContent {
  lines: ObsLine[];
  /** Judul lagu atau referensi ayat, di atas teks. */
  title: string | null;
}

/** Isi pita; null = tidak ada yang ditampilkan (layar hitam, logo, foto/video, hitung mundur). */
export function obsContent(live: LiveState, look: Pick<ObsLook, "title" | "cover">): ObsContent | null {
  const slide = live.slide;
  if (!slide || live.mode !== "normal") return null;
  if (!look.cover && (slide.layout === "cover" || slide.layout === "closing")) return null;
  let text = slide.layout === "warta" ? pagePlainText(slide.text) : slide.text;
  // Editor bebas: teks slide diganti kotak teks buatan sendiri.
  if (slide.layer?.hideText) {
    text = slide.layer.elements
      .filter((e) => e.kind === "text" && e.text?.trim())
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((e) => e.text!.trim())
      .join("\n");
  }
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line): ObsLine => {
      if (line.startsWith("# ")) return { text: line.slice(2).trim(), heading: true };
      const r = splitRole(line);
      return r ? { text: r.text, role: { sign: r.role, kind: r.kind } } : { text: line };
    })
    .filter((l) => l.text || l.role);
  if (lines.length === 0) return null;
  const title = slide.songTitle
    ? [slide.songCode, slide.songTitle].filter(Boolean).join(" · ")
    : slide.layout === "warta"
      ? null
      : slide.caption?.trim() || null;
  return { lines, title: look.title ? title : null };
}
