// Pengaturan aplikasi (disimpan di SQLite lewat perintah settings_get/set).

import { useEffect, useState } from "react";
import { api, onSettingsChange } from "./api";
import { DEFAULT_THEME_ID, THEME_KEY, themeById } from "./themes";
import { parseMs, parseSceneEffect, parseTextEffect, type SceneEffect, type TextEffect } from "./transitions";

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
};

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function legacyTheme(): string | null {
  return typeof localStorage === "undefined" ? null : localStorage.getItem(THEME_KEY);
}

export function parseSettings(raw: Record<string, string>): Settings {
  const d = DEFAULT_SETTINGS;
  const logo = Number(raw.logo_media_id);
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
    defaultTheme: themeById(raw.default_theme ?? legacyTheme()).id,
    uiTheme: raw.ui_theme === "light" || raw.ui_theme === "system" ? raw.ui_theme : "dark",
    uiLanguage: raw.ui_language === "en" ? "en" : "id",
    songTitle: raw.song_title !== "off",
    remoteEnabled: raw.remote_enabled === "on",
    remotePort: Math.round(clamp(Number(raw.remote_port ?? d.remotePort), 1024, 65535, d.remotePort)),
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
};

export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const text = typeof value === "boolean" ? (value ? "on" : "off") : value === null || value === "" ? null : String(value);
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
