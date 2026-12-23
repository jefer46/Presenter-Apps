import { describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({ api: {}, onSettingsChange: () => Promise.resolve(() => {}) }));
vi.mock("./media", () => ({
  toLiveMedia: (m: { id: number; kind: string }) => ({ kind: m.kind, src: `file${m.id}`, dim: 0 }),
}));

import { customLook, customThemeDef, setCustomThemes, setPreviewTheme, PREVIEW_THEME_ID } from "./customThemes";
import { allThemes, textWidthFactor, themeById } from "./themes";
import type { Media } from "./types";

const media = [
  { id: 1, kind: "image", missing: false },
  { id: 2, kind: "video", missing: false },
  { id: 3, kind: "image", missing: true },
] as unknown as Media[];

describe("Tema Saya", () => {
  it("registers custom themes with their media, colours and text area", () => {
    setCustomThemes(
      [
        { id: 7, name: "Salib Biru", config: { mediaId: 1, contentMediaId: 2, dim: 30, position: "right" } },
        { id: 8, name: "Hilang", config: { mediaId: 3 } },
      ],
      media,
    );
    const theme = themeById("saya-7");
    expect(theme.name).toBe("Salib Biru");
    expect(theme.group).toBe("saya");
    expect(textWidthFactor(theme)).toBeGreaterThan(1.5);
    expect(customLook("saya-7")?.cover?.src).toBe("file1");
    expect(customLook("saya-7")?.content?.src).toBe("file2");
    expect(customLook("saya-7")?.cover?.dim).toBe(30);
    expect(customLook("saya-8")?.cover).toBeNull();
    expect(allThemes()[0].id).toBe("saya-7");
    // Tema Saya yang tidak ada (mis. ibadah dari komputer lain): latar hitam polos.
    expect(themeById("saya-99").id).toBe("hitam");
    expect(themeById("tidak-ada").id).toBe("samudra");
  });

  it("keeps the preview theme next to the saved ones", () => {
    setPreviewTheme({ mediaId: 1, position: "center" }, "Baru", media);
    expect(customLook(PREVIEW_THEME_ID)?.cover?.src).toBe("file1");
    expect(themeById("saya-7").name).toBe("Salib Biru");
    setPreviewTheme(null, "", media);
    expect(customLook(PREVIEW_THEME_ID)).toBeNull();
    expect(textWidthFactor(customThemeDef({ id: 1, name: "x", config: {} }))).toBe(1);
  });
});
