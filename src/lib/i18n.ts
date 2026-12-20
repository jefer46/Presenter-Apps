// Bahasa antarmuka operator. Teks Indonesia adalah kuncinya: t("Simpan")
// mengembalikan "Save" bila bahasa Inggris dipilih. Teks slide (lirik,
// liturgi, ayat) tidak diterjemahkan.

import { EN } from "./i18n-en";

export type Lang = "id" | "en";

let lang: Lang = "id";

export function setLanguage(next: Lang): void {
  lang = next;
  if (typeof document !== "undefined") document.documentElement.lang = next;
}

export function getLanguage(): Lang {
  return lang;
}

/** Locale untuk tanggal dan angka. */
export function locale(): string {
  return lang === "en" ? "en-GB" : "id-ID";
}

/** Menerjemahkan teks; `{nama}` diganti nilai dari `vars`. */
export function t(text: string, vars?: Record<string, string | number>): string {
  const out = lang === "en" ? (EN[text] ?? text) : text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out;
}
