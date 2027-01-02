// Pengaturan aplikasi (disimpan di SQLite lewat perintah settings_get/set).

import { useEffect, useState } from "react";
import { api, onSettingsChange } from "./api";
import { DEFAULT_THEME_ID, THEME_KEY, themeById } from "./themes";
import { parseMs, parseSceneEffect, parseTextEffect, type SceneEffect, type TextEffect } from "./transitions";
import { parseFavorites } from "./filter";
import { DEFAULT_OBS_LOOK, parseObsLook, type ObsLook } from "./obs";
import { parseDesign, parseSavedDesigns, type SavedDesign } from "./slideDesign";
import type { SlideDesign, SlideStyle } from "./types";

export interface Settings {
  /** Nama monitor proyektor, "auto" (monitor kedua), atau "window". */
  outputMonitor: string;
  /** Buka proyektor otomatis bila monitor kedua (mode Extend) terdeteksi. */
  outputAutostart: boolean;
  /** Satu layar / mode Duplicate: proyektor jendela biasa atau layar penuh. */
  singleScreen: "window" | "fullscreen";
  /** Nama monitor layar panggung, atau "window". */
  stageMonitor: string;
  logoMediaId: number | null;
  churchName: string;
  /** Pengali ukuran teks maksimum (0,8–1,4). */
  textScale: number;
  /** Efek teks saat slide berganti di latar yang sama. */
  transition: TextEffect;
  transitionMs: number;
  /** Efek saat latar, tema, atau mode (Logo/Hitam/Sembunyi) berganti. */
  sceneTransition: SceneEffect;
  sceneTransitionMs: number;
  /** Baris lirik per slide. */
  lyricLines: number;
  defaultTheme: string;
  /** Tampilan aplikasi operator (bukan tema slide). */
  uiTheme: "dark" | "light" | "system";
  uiLanguage: "id" | "en";
  /** Judul lagu tampil di atas lirik. */
  songTitle: boolean;
  /** Remote HP lewat Wi-Fi (server di komputer ini). */
  remoteEnabled: boolean;
  remotePort: number;
  /** Rasio layar slide (proyektor, pratinjau, thumbnail). */
  aspectRatio: AspectRatio;
  /** Huruf slide bawaan; "" = huruf tema. */
  slideFont: string;
  /** Ukuran huruf minimum: teks yang lebih kecil dipecah ke slide berikutnya. */
  minFontSize: MinFontSize;
  /** "uniform": satu ukuran huruf untuk semua slide isi; teks yang tidak muat dipecah. */
  fontMode: "auto" | "uniform";
  /** Ukuran huruf mode seragam, cqh (persen tinggi slide). */
  uniformFontSize: number;
  /** Layar logo (tombol L): latar, ukuran gambar logo, nama gereja, dan teks tambahan. */
  logoBackground: "theme" | "black" | "color" | "media";
  logoBackgroundId: number | null;
  /** Warna latar layar logo bila `logoBackground` = "color". */
  logoBackgroundColor: string;
  logoSize: LogoSize;
  logoShowName: boolean;
  logoCaption: string;
  /** Teks bebas layar logo (baris "# " = besar); "" = nama gereja + teks tambahan. */
  logoText: string;
  /** Huruf/ukuran/warna teks layar logo. */
  logoStyle: SlideStyle | null;
  /** Gambar logo pojok (props); null = sama dengan gambar logo. */
  propLogoId: number | null;
  messageSize: "small" | "medium" | "large";
  messageSpeed: "slow" | "normal" | "fast";
  messagePosition: "bottom" | "top";
  messageStyle: MessageStyle;
  /** Pesan berjalan, diam di tengah, atau otomatis (pesan pendek diam). */
  messageMotion: "auto" | "scroll" | "static";
  /** Props di pojok layar: posisi logo dan jam, ukuran, dan format jam. */
  propLogoCorner: Corner;
  propClockCorner: Corner;
  propSize: "small" | "medium" | "large";
  clockFormat: "24" | "12";
  /** Garis tepi huruf slide bawaan "#rrggbb"; "" = tanpa. */
  textOutline: string;
  /** Tebal garis tepi huruf, persen ukuran huruf (1–15). */
  textOutlineWidth: number;
  /** Bawaan semua slide: warna P/J/P+J dan desain judul lagu. */
  slideDesign: SlideDesign | null;
  /** Template hasil ubah warna yang disimpan pengguna. */
  savedDesigns: SavedDesign[];
  /** Logo Warta per kata kunci: ibadah yang namanya memuat kata kunci memakai logo itu. */
  wartaLogos: WartaLogoRule[];
  /** Id tema favorit, yang terbaru di depan. */
  favoriteThemes: string[];
  /** Template slide favorit: id template, atau "saved:<nama>". */
  favoriteTemplates: string[];
  /** Halaman teks untuk OBS di 127.0.0.1. */
  obsEnabled: boolean;
  obsLook: ObsLook;
  /** Pemutar audio: volume 0–1 dan pengulangan. */
  audioVolume: number;
  audioRepeat: "off" | "all" | "one";
}

export interface WartaLogoRule {
  keyword: string;
  mediaId: number | null;
}

/** Kata kunci bawaan (BIPRA + Lansia); logo diunggah di Pengaturan → Logo Warta. */
export const DEFAULT_WARTA_LOGOS: WartaLogoRule[] = ["WKI", "PKB", "PEMUDA", "REMAJA", "ANAK", "LANSIA"].map((keyword) => ({
  keyword,
  mediaId: null,
}));

export function parseWartaLogos(raw: string | undefined): WartaLogoRule[] {
  if (!raw) return DEFAULT_WARTA_LOGOS;
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return DEFAULT_WARTA_LOGOS;
    return list
      .map((r): WartaLogoRule | null => {
        if (!r || typeof r !== "object") return null;
        const o = r as { k?: unknown; m?: unknown };
        const keyword = typeof o.k === "string" ? o.k.trim().toUpperCase().slice(0, 40) : "";
        const m = Number(o.m);
        return { keyword, mediaId: Number.isInteger(m) && m > 0 ? m : null };
      })
      .filter((r): r is WartaLogoRule => r !== null)
      .slice(0, 40);
  } catch {
    return DEFAULT_WARTA_LOGOS;
  }
}

/** Bentuk ringkas untuk disimpan (batas panjang nilai pengaturan). */
export function serializeWartaLogos(rules: WartaLogoRule[]): string {
  return JSON.stringify(rules.map((r) => ({ k: r.keyword.trim().toUpperCase(), m: r.mediaId })));
}

export const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type Corner = (typeof CORNERS)[number];

export type AspectRatio = "16:9" | "16:10" | "4:3";
export const ASPECT_RATIOS: AspectRatio[] = ["16:9", "16:10", "4:3"];
export type MinFontSize = "off" | "small" | "medium" | "large";
export type LogoSize = "small" | "medium" | "large" | "full";
export const MESSAGE_STYLES = ["red", "dark", "gold", "blue", "light", "glass"] as const;
export type MessageStyle = (typeof MESSAGE_STYLES)[number];

function oneOf<T extends string>(value: string | undefined, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export const DEFAULT_SETTINGS: Settings = {
  outputMonitor: "auto",
  outputAutostart: true,
  singleScreen: "window",
  stageMonitor: "window",
  logoMediaId: null,
  churchName: "",
  textScale: 1,
  transition: "fade",
  transitionMs: 400,
  sceneTransition: "fade",
  sceneTransitionMs: 600,
  lyricLines: 4,
  defaultTheme: DEFAULT_THEME_ID,
  uiTheme: "dark",
  uiLanguage: "id",
  songTitle: true,
  remoteEnabled: false,
  remotePort: 8765,
  aspectRatio: "16:9",
  slideFont: "",
  minFontSize: "medium",
  fontMode: "auto",
  uniformFontSize: 6,
  logoBackground: "theme",
  logoBackgroundId: null,
  logoSize: "large",
  logoShowName: false,
  logoCaption: "",
  logoBackgroundColor: "#0b1a33",
  logoText: "",
  logoStyle: null,
  propLogoId: null,
  messageSize: "medium",
  messageSpeed: "normal",
  messagePosition: "bottom",
  messageStyle: "red",
  messageMotion: "auto",
  propLogoCorner: "top-right",
  propClockCorner: "top-left",
  propSize: "medium",
  clockFormat: "24",
  textOutline: "",
  textOutlineWidth: 5,
  slideDesign: null,
  savedDesigns: [],
  wartaLogos: DEFAULT_WARTA_LOGOS,
  favoriteThemes: [],
  favoriteTemplates: [],
  obsEnabled: false,
  obsLook: DEFAULT_OBS_LOOK,
  audioVolume: 0.8,
  audioRepeat: "off",
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Gaya teks dari JSON pengaturan; nilai yang tidak sah dibuang. */
export function parseStyle(raw: string | undefined): SlideStyle | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const out: SlideStyle = {};
    if (typeof v.font === "string" && v.font.trim()) out.font = v.font.trim().slice(0, 80);
    if (typeof v.size === "number" && Number.isFinite(v.size)) out.size = Math.min(1.6, Math.max(0.6, v.size));
    if (typeof v.color === "string" && HEX_COLOR.test(v.color)) out.color = v.color.toLowerCase();
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

function idOrNull(raw: string | undefined): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function legacyTheme(): string | null {
  return typeof localStorage === "undefined" ? null : localStorage.getItem(THEME_KEY);
}

export function parseSettings(raw: Record<string, string>): Settings {
  const d = DEFAULT_SETTINGS;
  const logo = Number(raw.logo_media_id);
  const logoBg = Number(raw.logo_bg_media);
  return {
    outputMonitor: raw.output_monitor || d.outputMonitor,
    outputAutostart: raw.output_autostart !== "off",
    singleScreen: raw.single_screen === "fullscreen" ? "fullscreen" : "window",
    stageMonitor: raw.stage_monitor || d.stageMonitor,
    logoMediaId: Number.isInteger(logo) && logo > 0 ? logo : null,
    churchName: raw.church_name ?? "",
    textScale: clamp(Number(raw.text_scale ?? d.textScale), 0.8, 1.4, d.textScale),
    transition: parseTextEffect(raw.transition, d.transition),
    transitionMs: parseMs(raw.transition_ms, d.transitionMs),
    sceneTransition: parseSceneEffect(raw.scene_transition, d.sceneTransition),
    sceneTransitionMs: parseMs(raw.scene_transition_ms, d.sceneTransitionMs),
    lyricLines: Math.round(clamp(Number(raw.lyric_lines ?? d.lyricLines), 2, 8, d.lyricLines)),
    // Versi sebelumnya menyimpan tema bawaan di localStorage.
    // "Tema Saya" (saya-<id>) dimuat terpisah dari database, jadi id-nya disimpan apa adanya.
    defaultTheme: /^saya-\d+$/.test(raw.default_theme ?? "")
      ? raw.default_theme!
      : themeById(raw.default_theme ?? legacyTheme()).id,
    uiTheme: raw.ui_theme === "light" || raw.ui_theme === "system" ? raw.ui_theme : "dark",
    uiLanguage: raw.ui_language === "en" ? "en" : "id",
    songTitle: raw.song_title !== "off",
    remoteEnabled: raw.remote_enabled === "on",
    remotePort: Math.round(clamp(Number(raw.remote_port ?? d.remotePort), 1024, 65535, d.remotePort)),
    aspectRatio: oneOf(raw.aspect_ratio, ASPECT_RATIOS, d.aspectRatio),
    slideFont: (raw.slide_font ?? "").slice(0, 80),
    minFontSize: oneOf(raw.min_font, ["off", "small", "medium", "large"] as const, d.minFontSize),
    fontMode: raw.font_mode === "uniform" ? "uniform" : "auto",
    logoBackground: oneOf(raw.logo_bg, ["theme", "black", "color", "media"] as const, d.logoBackground),
    logoBackgroundColor: raw.logo_bg_color && HEX_COLOR.test(raw.logo_bg_color) ? raw.logo_bg_color.toLowerCase() : d.logoBackgroundColor,
    logoText: (raw.logo_text ?? "").slice(0, 500),
    logoStyle: parseStyle(raw.logo_style),
    propLogoId: idOrNull(raw.prop_logo_media),
    logoBackgroundId: Number.isInteger(logoBg) && logoBg > 0 ? logoBg : null,
    logoSize: oneOf(raw.logo_size, ["small", "medium", "large", "full"] as const, d.logoSize),
    logoShowName: raw.logo_name === "on",
    logoCaption: (raw.logo_caption ?? "").slice(0, 120),
    uniformFontSize: clamp(Number(raw.uniform_font ?? d.uniformFontSize), 3.5, 11, d.uniformFontSize),
    messageSize: oneOf(raw.message_size, ["small", "medium", "large"] as const, d.messageSize),
    messageSpeed: oneOf(raw.message_speed, ["slow", "normal", "fast"] as const, d.messageSpeed),
    messagePosition: oneOf(raw.message_position, ["bottom", "top"] as const, d.messagePosition),
    messageStyle: oneOf(raw.message_style, MESSAGE_STYLES, d.messageStyle),
    messageMotion: oneOf(raw.message_motion, ["auto", "scroll", "static"] as const, d.messageMotion),
    propLogoCorner: oneOf(raw.prop_logo_corner, CORNERS, d.propLogoCorner),
    propClockCorner: oneOf(raw.prop_clock_corner, CORNERS, d.propClockCorner),
    propSize: oneOf(raw.prop_size, ["small", "medium", "large"] as const, d.propSize),
    clockFormat: oneOf(raw.clock_format, ["24", "12"] as const, d.clockFormat),
    textOutline: raw.text_outline && HEX_COLOR.test(raw.text_outline) ? raw.text_outline.toLowerCase() : "",
    textOutlineWidth: clamp(Number(raw.text_outline_width ?? d.textOutlineWidth), 1, 15, d.textOutlineWidth),
    wartaLogos: parseWartaLogos(raw.warta_logos),
    slideDesign: parseDesign(raw.slide_design),
    savedDesigns: parseSavedDesigns(raw.slide_templates),
    favoriteThemes: parseFavorites(raw.favorite_themes),
    favoriteTemplates: parseFavorites(raw.favorite_templates),
    obsEnabled: raw.obs_enabled === "on",
    obsLook: parseObsLook(raw.obs_look),
    audioVolume: clamp(Number(raw.audio_volume ?? d.audioVolume), 0, 1, d.audioVolume),
    audioRepeat: oneOf(raw.audio_repeat, ["off", "all", "one"] as const, d.audioRepeat),
  };
}

const KEY_OF: Record<keyof Settings, string> = {
  outputMonitor: "output_monitor",
  outputAutostart: "output_autostart",
  singleScreen: "single_screen",
  stageMonitor: "stage_monitor",
  logoMediaId: "logo_media_id",
  churchName: "church_name",
  textScale: "text_scale",
  transition: "transition",
  transitionMs: "transition_ms",
  sceneTransition: "scene_transition",
  sceneTransitionMs: "scene_transition_ms",
  lyricLines: "lyric_lines",
  defaultTheme: "default_theme",
  uiTheme: "ui_theme",
  uiLanguage: "ui_language",
  songTitle: "song_title",
  remoteEnabled: "remote_enabled",
  remotePort: "remote_port",
  aspectRatio: "aspect_ratio",
  slideFont: "slide_font",
  minFontSize: "min_font",
  fontMode: "font_mode",
  uniformFontSize: "uniform_font",
  logoBackground: "logo_bg",
  logoBackgroundId: "logo_bg_media",
  logoSize: "logo_size",
  logoShowName: "logo_name",
  logoCaption: "logo_caption",
  logoBackgroundColor: "logo_bg_color",
  logoText: "logo_text",
  logoStyle: "logo_style",
  propLogoId: "prop_logo_media",
  messageSize: "message_size",
  messageSpeed: "message_speed",
  messagePosition: "message_position",
  messageStyle: "message_style",
  messageMotion: "message_motion",
  propLogoCorner: "prop_logo_corner",
  propClockCorner: "prop_clock_corner",
  propSize: "prop_size",
  clockFormat: "clock_format",
  textOutline: "text_outline",
  textOutlineWidth: "text_outline_width",
  wartaLogos: "warta_logos",
  slideDesign: "slide_design",
  savedDesigns: "slide_templates",
  favoriteThemes: "favorite_themes",
  favoriteTemplates: "favorite_templates",
  obsEnabled: "obs_enabled",
  obsLook: "obs_look",
  audioVolume: "audio_volume",
  audioRepeat: "audio_repeat",
};

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const text =
    typeof value === "boolean"
      ? value
        ? "on"
        : "off"
      : value === null || value === ""
        ? null
        : key === "wartaLogos"
          ? serializeWartaLogos(value as WartaLogoRule[])
          : typeof value === "object"
            ? JSON.stringify(value)
          : String(value);
  return api.setSetting(KEY_OF[key], text);
}

/** Pengaturan terkini; ikut berubah bila diubah di jendela mana pun. */
export function useSettings(onError?: (e: unknown) => void): Settings {
  const [settings, setSettings] = useState<Settings>(() => parseSettings({}));
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .getSettings()
        .then((raw) => alive && setSettings(parseSettings(raw)))
        .catch((e) => onError?.(e));
    const unlisten = onSettingsChange(load);
    void load();
    return () => {
      alive = false;
      void unlisten.then((fn) => fn());
    };
  }, [onError]);
  return settings;
}
