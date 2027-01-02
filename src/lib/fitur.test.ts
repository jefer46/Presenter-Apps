import { describe, expect, it } from "vitest";
import { clockOf, neighbour } from "./audioPlayer";
import { matchesWords, parseFavorites, toggleFavorite } from "./filter";
import { mediaItemBackground, mediaItemInput, parseMediaItem } from "./mediaItem";
import { DEFAULT_OBS_LOOK, obsContent, parseObsLook } from "./obs";
import { serviceItemDeck } from "./service";
import { applySlideBackground } from "./slideBackground";
import type { SavedDesign } from "./slideDesign";
import { buildTemplateFile, mergeTemplates, parseTemplateFile } from "./templateFile";
import { SLIDE_TEMPLATES } from "./slideTemplates";
import type { LiveState, Media, ServiceInput, ServiceItem } from "./types";

describe("saringan dan favorit", () => {
  it("matches words in any order", () => {
    expect(matchesWords("natal emas", "Emas Malam", "tema Natal")).toBe(true);
    expect(matchesWords("natal biru", "Emas Malam", "tema Natal")).toBe(false);
    expect(matchesWords("  ", "apa saja")).toBe(true);
  });

  it("toggles and cleans favourites", () => {
    expect(toggleFavorite(["a"], "b")).toEqual(["b", "a"]);
    expect(toggleFavorite(["b", "a"], "b")).toEqual(["a"]);
    expect(parseFavorites('["a", 3, "a", "b"]')).toEqual(["a", "b"]);
    expect(parseFavorites("rusak")).toEqual([]);
  });
});

describe("template ke komputer lain", () => {
  const id = SLIDE_TEMPLATES[0].id;
  const a: SavedDesign = { kind: "slide", name: "Biru", id, colors: { bg: "#112233" } };
  const other: SavedDesign = { ...a, colors: { bg: "#445566" } };

  it("round-trips through a file and rejects other files", () => {
    expect(parseTemplateFile(buildTemplateFile([a]))).toEqual([a]);
    expect(parseTemplateFile('{"format":"lain","templates":[]}')).toBeNull();
    expect(parseTemplateFile("bukan json")).toBeNull();
    // Desain yang tidak dikenal versi ini dibuang.
    expect(parseTemplateFile(buildTemplateFile([{ ...a, id: "tidak-ada" }]))).toEqual([]);
  });

  it("never overwrites a local template", () => {
    const first = mergeTemplates([a], [a, other]);
    expect(first).toMatchObject({ added: 1, same: 1, full: 0 });
    expect(first.list).toEqual([a, { ...other, name: "Biru (2)" }]);
    // File yang sama diimpor lagi: tidak ada yang digandakan.
    expect(mergeTemplates(first.list, [a, other])).toMatchObject({ added: 0, same: 2 });
  });
});

describe("tampilan OBS", () => {
  const live = (slide: Partial<LiveState["slide"] & object>, mode: LiveState["mode"] = "normal"): LiveState => ({
    mode,
    slide: { text: "", label: "", title: "", layout: "content", ...slide },
  });
  const all = { title: true, cover: true };

  it("shows lyrics with the song title, and roles", () => {
    expect(obsContent(live({ text: "satu\ndua", songTitle: "Judul", songCode: "KJ 1" }), all)).toEqual({
      lines: [{ text: "satu" }, { text: "dua" }],
      title: "KJ 1 · Judul",
    });
    expect(obsContent(live({ text: "# Salam\nP: Damai" }), all)?.lines).toEqual([
      { text: "Salam", heading: true },
      { text: "Damai", role: { sign: "P", kind: "leader" } },
    ]);
  });

  it("is empty when the projector shows no text", () => {
    for (const mode of ["black", "clear", "logo", "countdown"] as const) expect(obsContent(live({ text: "a" }, mode), all)).toBeNull();
    expect(obsContent(live({ text: "" }), all)).toBeNull();
    expect(obsContent(live({ text: "Sampul", layout: "cover" }), { title: true, cover: false })).toBeNull();
    expect(obsContent({ mode: "normal", slide: null }, all)).toBeNull();
  });

  it("uses the free editor text boxes from top to bottom", () => {
    const box = (text: string, y: number) => ({ id: text, kind: "text" as const, x: 0, y, w: 10, h: 10, text });
    expect(obsContent(live({ text: "asli", layer: { hideText: true, elements: [box("bawah", 50), box("atas", 5)] } }), all)?.lines).toEqual([
      { text: "atas" },
      { text: "bawah" },
    ]);
  });

  it("cleans stored looks", () => {
    expect(parseObsLook(undefined)).toEqual(DEFAULT_OBS_LOOK);
    expect(parseObsLook('{"style":"aneh","size":99,"boxColor":"red","title":false}')).toEqual({ ...DEFAULT_OBS_LOOK, size: 10, title: false });
    expect(parseObsLook("null")).toEqual(DEFAULT_OBS_LOOK);
  });
});

describe("butir foto/video", () => {
  const video = { id: 4, kind: "video", name: "Kesaksian", path: "/m4.mp4", thumbPath: null, dim: 40, missing: false } as Media;

  it("is one full slide that plays with sound, without dimming", () => {
    const input = mediaItemInput(video);
    expect(input).toMatchObject({ kind: "media", title: "Kesaksian", backgroundId: 4 });
    expect(serviceItemDeck({ id: 1, song: null, style: null, subtitle: null, ...input } as ServiceItem).slides).toHaveLength(1);
    const g = globalThis as { window?: unknown };
    const had = g.window;
    g.window = {};
    expect(mediaItemBackground(video, input.body)).toMatchObject({ sound: true, loop: false, fit: "contain", dim: 0 });
    g.window = had;
    expect(mediaItemBackground({ ...video, missing: true }, input.body)).toBeNull();
    expect(parseMediaItem("rusak")).toEqual({ sound: true, loop: false, fit: "contain" });
  });

  it("keeps its file when a background is applied to every slide", () => {
    const input = { title: "x", items: [mediaItemInput(video), { kind: "text", title: "T", body: "a", backgroundId: 9 }] } as ServiceInput;
    for (const value of [{ kind: "color", color: "#000000" }, { kind: "theme" }] as const) {
      const out = applySlideBackground(input, { kind: "cover" }, value, "all");
      expect(out.items.map((i) => i.backgroundId)).toEqual([4, null]);
    }
  });
});

describe("pemutar audio", () => {
  const list = [
    { id: 1, missing: false },
    { id: 2, missing: true },
    { id: 3, missing: false },
  ];
  it("skips missing files and wraps around", () => {
    expect(neighbour(list, 1, 1, false)).toBe(3);
    expect(neighbour(list, 3, 1, true)).toBe(1);
    expect(neighbour(list, 3, 1, false)).toBeNull();
    expect(neighbour(list, 1, -1, true)).toBe(3);
    expect(neighbour([], 1, 1, true)).toBeNull();
  });
  it("formats times", () => {
    expect([clockOf(75), clockOf(NaN), clockOf(3700)]).toEqual(["1:15", "0:00", "1:01:40"]);
  });
});
