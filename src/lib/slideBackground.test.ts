import { describe, expect, it } from "vitest";
import { applySlideBackground, currentBackground, shiftAfterDelete } from "./slideBackground";
import type { ServiceInput } from "./types";

const base = (): ServiceInput => ({
  id: 1,
  title: "Ibadah",
  backgroundId: 5,
  coverBackground: null,
  closingBackground: null,
  items: [
    { id: 10, kind: "text", title: "A", body: "a", style: { color: "#ffffff" }, slideBackgrounds: { "1": { kind: "theme" } } },
    { id: 11, kind: "song", title: "B", body: "b", backgroundId: 7 },
  ],
});

describe("applySlideBackground", () => {
  it("sets and clears one slide", () => {
    const red = { kind: "color", color: "#aa0000" } as const;
    const one = applySlideBackground(base(), { kind: "item", itemId: 11, index: 2 }, red, "slide");
    expect(one.items[1].slideBackgrounds).toEqual({ "2": red });
    expect(one.items[0].slideBackgrounds).toEqual({ "1": { kind: "theme" } });
    const cleared = applySlideBackground(base(), { kind: "item", itemId: 10, index: 1 }, null, "slide");
    expect(cleared.items[0].slideBackgrounds).toBeNull();
    expect(applySlideBackground(base(), { kind: "cover" }, red, "slide").coverBackground).toEqual(red);
    expect(currentBackground({ items: [{ id: 10, slideBackgrounds: { "1": red } }] }, { kind: "item", itemId: 10, index: 1 })).toEqual(red);
  });

  it("media for all slides except the cover keeps the cover as it was", () => {
    const out = applySlideBackground(base(), { kind: "item", itemId: 10, index: 0 }, { kind: "media", mediaId: 9 }, "items");
    expect(out.backgroundId).toBe(9);
    expect(out.coverBackground).toEqual({ kind: "media", mediaId: 5 });
    expect(out.closingBackground).toBeNull();
    expect(out.items.every((i) => i.backgroundId == null && i.slideBackgrounds == null)).toBe(true);
    expect(out.items[0].style).toEqual({ color: "#ffffff" });
  });

  it("media for all slides including the cover", () => {
    const out = applySlideBackground(
      { ...base(), coverBackground: { kind: "theme" } },
      { kind: "cover" },
      { kind: "media", mediaId: 9 },
      "all",
    );
    expect(out.backgroundId).toBe(9);
    expect(out.coverBackground).toBeNull();
  });

  it("colour for all slides is set per item and on the closing", () => {
    const blue = { kind: "color", color: "#0000aa" } as const;
    const out = applySlideBackground(base(), { kind: "item", itemId: 10, index: 0 }, blue, "items");
    expect(out.items[0].style).toEqual({ color: "#ffffff", background: "#0000aa" });
    expect(out.items[1].style).toEqual({ background: "#0000aa" });
    expect(out.items[1].backgroundId).toBeNull();
    expect(out.closingBackground).toEqual(blue);
    expect(out.coverBackground).toBeNull();
    expect(out.backgroundId).toBe(5);
    const all = applySlideBackground(base(), { kind: "item", itemId: 10, index: 0 }, blue, "all");
    expect(all.coverBackground).toEqual(blue);
  });

  it("theme for all slides except the cover clears the service background", () => {
    const out = applySlideBackground(base(), { kind: "closing" }, { kind: "theme" }, "items");
    expect(out.backgroundId).toBeNull();
    expect(out.coverBackground).toEqual({ kind: "media", mediaId: 5 });
  });

  it("default for all slides removes colour overrides", () => {
    const coloured = applySlideBackground(base(), { kind: "item", itemId: 10, index: 0 }, { kind: "color", color: "#111111" }, "all");
    const out = applySlideBackground(coloured, { kind: "item", itemId: 10, index: 0 }, null, "all");
    expect(out.items[0].style).toEqual({ color: "#ffffff" });
    expect(out.items[1].style).toBeNull();
    expect(out.coverBackground).toBeNull();
    expect(out.closingBackground).toBeNull();
  });
});

describe("shiftAfterDelete", () => {
  it("drops the removed slide and shifts later ones", () => {
    const t = { kind: "theme" } as const;
    expect(shiftAfterDelete({ "0": t, "2": t, "3": { kind: "media", mediaId: 1 } }, 2)).toEqual({
      "0": t,
      "2": { kind: "media", mediaId: 1 },
    });
    expect(shiftAfterDelete({ "1": t }, 1)).toBeNull();
    expect(shiftAfterDelete(null, 0)).toBeNull();
  });
});
