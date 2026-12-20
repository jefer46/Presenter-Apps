// "Tema Saya": tema dari gambar/video milik pengguna. Daftarnya dimuat dari
// database di setiap jendela (operator, proyektor, panggung) dan dimuat ulang
// saat pengaturan berubah, sehingga tampilannya selalu sama di semua layar.

import { useEffect, useState } from "react";
import { api, onSettingsChange } from "./api";
import { toLiveMedia } from "./media";
import { setCustomThemeDefs, type Theme } from "./themes";
import type { CustomTheme, CustomThemeConfig, LiveMedia, Media } from "./types";

export const CUSTOM_PREFIX = "saya-";

export function customThemeId(id: number): string {
  return `${CUSTOM_PREFIX}${id}`;
}

export function isCustomTheme(id: string | null | undefined): boolean {
  return !!id && id.startsWith(CUSTOM_PREFIX);
}

/** Tampilan Tema Saya yang sudah dibuka: latar sampul/penutup, latar isi, dan pengaturan teks. */
export interface CustomLook {
  cover: LiveMedia | null;
  content: LiveMedia | null;
  config: CustomThemeConfig;
}

let looks = new Map<string, CustomLook>();

export function customLook(themeId: string | null | undefined): CustomLook | null {
  return themeId ? looks.get(themeId) ?? null : null;
}

/** Definisi tema (untuk katalog dan perhitungan ukuran teks) dari satu Tema Saya. */
export function customThemeDef(theme: Pick<CustomTheme, "id" | "name" | "config">): Theme {
  const side = theme.config.position === "left" || theme.config.position === "right";
  const accent = theme.config.accentColor ?? theme.config.headingColor ?? "#ffffff";
  return {
    id: customThemeId(theme.id),
    name: theme.name,
    description: "Tema dari gambar sendiri.",
    tone: theme.config.tone ?? "dark",
    swatch: ["#0b1220", accent, theme.config.textColor ?? "#ffffff"],
    charWidth: 0.6,
    titleCharWidth: 0.64,
    coverWidth: side ? 55 : 75,
    textArea: side ? 0.56 : 0.88,
    group: "saya",
  };
}

function mediaFor(id: number | null | undefined, media: Media[], dim: number): LiveMedia | null {
  const m = id == null ? undefined : media.find((x) => x.id === id && !x.missing);
  return m ? { ...toLiveMedia(m), dim } : null;
}

/** Tampilan satu Tema Saya dengan media dari pustaka. */
export function lookOf(config: CustomThemeConfig, media: Media[]): CustomLook {
  const dim = Math.min(80, Math.max(0, config.dim ?? 0));
  const cover = mediaFor(config.mediaId, media, dim);
  return { cover, content: mediaFor(config.contentMediaId, media, dim) ?? cover, config };
}

let saved: CustomTheme[] = [];
let preview: CustomTheme | null = null;
let mediaList: Media[] = [];

function register(): void {
  const list = preview ? [...saved, preview] : saved;
  looks = new Map(list.map((theme) => [customThemeId(theme.id), lookOf(theme.config, mediaList)]));
  setCustomThemeDefs(list.map(customThemeDef));
}

export function setCustomThemes(list: CustomTheme[], media: Media[]): void {
  saved = list;
  mediaList = media;
  register();
}

/** Id tema pratinjau di editor Tema Saya (belum disimpan). */
export const PREVIEW_THEME_ID = customThemeId(0);

/** Mendaftarkan tema yang sedang disunting agar bisa dipratinjau; null = hapus pratinjau. */
export function setPreviewTheme(config: CustomThemeConfig | null, name: string, media: Media[]): void {
  preview = config ? { id: 0, name, config } : null;
  mediaList = media;
  register();
}

/**
 * Memuat Tema Saya (dan media latarnya) lalu mendaftarkannya; dimuat ulang
 * saat pengaturan atau tema berubah. Nilai kembali berganti setiap kali
 * daftar dimuat, agar jendela menggambar ulang slidenya.
 */
export function useCustomThemes(onError?: (e: unknown) => void): CustomTheme[] {
  const [themes, setThemes] = useState<CustomTheme[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      Promise.all([api.listCustomThemes(), api.listMedia()])
        .then(([list, media]) => {
          if (!alive) return;
          setCustomThemes(list, media);
          setThemes(list);
        })
        .catch((e) => onError?.(e));
    void load();
    const unlisten = onSettingsChange(() => void load());
    return () => {
      alive = false;
      void unlisten.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return themes;
}
