import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLanguage, locale, setLanguage, t } from "./i18n";
import { EN } from "./i18n-en";
import { PdfCopyForbiddenError } from "./pdf";
import { THEMES, THEME_GROUPS } from "./themes";
import { SCENE_EFFECT_LABEL, TEXT_EFFECT_LABEL } from "./transitions";

const SRC = join(__dirname, "..");

function sources(dir = SRC): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.tsx?$/.test(e.name) && !/\.test\.ts$|i18n-en\.ts$/.test(e.name) ? [path] : [];
  });
}

const STR = String.raw`"(?:[^"\\]|\\.)*"`;

/** Kunci dari t("…") dan t(kondisi ? "…" : "…"). */
function literalKeys(): Set<string> {
  const keys = new Set<string>();
  const direct = new RegExp(String.raw`\bt\(\s*(${STR})`, "g");
  const ternary = new RegExp(String.raw`\bt\([^"()]*\?\s*(${STR})\s*:\s*(${STR})`, "g");
  for (const file of sources()) {
    const src = readFileSync(file, "utf8");
    for (const m of src.matchAll(direct)) keys.add(JSON.parse(m[1]));
    for (const m of src.matchAll(ternary)) keys.add(JSON.parse(m[1])).add(JSON.parse(m[2]));
  }
  return keys;
}

/** Nilai teks dari konstanta `const NAME = { k: "…" }` atau `[["…", "…"]]` (unsur kedua). */
function constantTexts(file: string, name: string): string[] {
  const src = readFileSync(join(SRC, file), "utf8");
  const start = src.indexOf(`const ${name}`);
  expect(start, `${name} di ${file}`).toBeGreaterThan(-1);
  const body = src.slice(start, src.indexOf(";\n", start));
  const values = [...body.matchAll(new RegExp(String.raw`:\s*(${STR})`, "g"))].map((m) => JSON.parse(m[1]));
  const pairs = [...body.matchAll(new RegExp(String.raw`\[\s*${STR}\s*,\s*(${STR})`, "g"))].map((m) => JSON.parse(m[1]));
  return [...values, ...pairs];
}

afterEach(() => setLanguage("id"));

describe("i18n", () => {
  it("returns Indonesian by default and English when chosen", () => {
    expect(getLanguage()).toBe("id");
    expect(t("Simpan")).toBe("Simpan");
    expect(locale()).toBe("id-ID");
    setLanguage("en");
    expect(t("Simpan")).toBe("Save");
    expect(t("{n} menit", { n: 5 })).toBe("5 min");
    expect(t("Teks yang belum diterjemahkan")).toBe("Teks yang belum diterjemahkan");
    expect(locale()).toBe("en-GB");
  });

  it("has an English text for every key used in the app", () => {
    const keys = new Set([
      ...literalKeys(),
      ...THEMES.map((th) => th.description),
      ...THEME_GROUPS.map(([, label]) => label),
      "Semua",
      ...Object.values(TEXT_EFFECT_LABEL),
      ...Object.values(SCENE_EFFECT_LABEL),
      ...constantTexts("lib/lyrics.ts", "SECTION_NAMES"),
      ...constantTexts("components/ServicePanel.tsx", "KIND_LABEL"),
      ...constantTexts("components/WordImportDialog.tsx", "KIND_LABEL"),
      ...constantTexts("components/ServiceItemEditor.tsx", "TITLES"),
      ...constantTexts("windows/StageApp.tsx", "MODE_LABEL"),
      ...constantTexts("components/HelpDialog.tsx", "SHORTCUTS"),
      ...constantTexts("components/HelpDialog.tsx", "STEPS"),
      "→  Spasi  PageDown",
      "B  atau  .",
      "Esc (di proyektor)",
      "Klik ganda (di proyektor)",
      // Tombol mode, tab, dan bantuan di OperatorApp / HelpDialog
      "Logo", "Kosongkan", "Hitam", "Tampilkan logo gereja (L)", "Sembunyikan teks, latar tetap (C)", "Layar hitam (B)",
      "Ibadah", "Lagu", "Alkitab", "Media", "Audio", "★ Favorit", "Panduan singkat", "Pintasan keyboard", "Tentang",
      // Pesan galat yang diterjemahkan lewat t(e.message)
      new PdfCopyForbiddenError().message,
    ]);
    const missing = [...keys].filter((k) => !(k in EN));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(350);
  });

  it("keeps placeholders in translations", () => {
    for (const [id, en] of Object.entries(EN)) {
      const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(names(en), id).toEqual(names(id));
    }
  });
});
