import { describe, expect, it } from "vitest";
import { applySlideLayer, currentLayer, resolveLayer, storedLayer } from "./slideLayer";
import type { ServiceInput, SlideLayer } from "./types";

const input: ServiceInput = {
  id: 1,
  title: "Ibadah",
  items: [
    { id: 10, kind: "text", title: "Votum", body: "a\n\nb\n\nc" },
    { id: 11, kind: "text", title: "Salam", body: "x" },
  ],
};

const layer: SlideLayer = {
  hideText: true,
  elements: [
    { id: "t", kind: "text", x: 10, y: 10, w: 50, h: 20, text: "Halo" },
    { id: "m", kind: "media", x: 0, y: 0, w: 30, h: 30, mediaId: 5, media: { kind: "image", src: "x", dim: 0 } },
  ],
};

describe("slide layers", () => {
  it("stores a layer without the opened media", () => {
    const stored = storedLayer(layer)!;
    expect(stored.elements[1].mediaId).toBe(5);
    expect("media" in stored.elements[1]).toBe(false);
    expect(storedLayer({ hideText: false, elements: [] })).toBeNull();
  });

  it("applies to one slide, all slides of an item, cover and closing", () => {
    const one = applySlideLayer(input, { kind: "item", itemId: 10, index: 1 }, layer);
    expect(Object.keys(one.items[0].slideLayers!)).toEqual(["1"]);
    expect(one.items[1].slideLayers).toBeUndefined();
    expect(currentLayer({ items: one.items.map((i) => ({ ...i, id: i.id! })) }, { kind: "item", itemId: 10, index: 1 })?.hideText).toBe(true);

    const all = applySlideLayer(one, { kind: "item", itemId: 10, index: 0 }, layer, "item", 3);
    expect(Object.keys(all.items[0].slideLayers!)).toEqual(["0", "1", "2"]);
    // Salinan terpisah: mengubah satu slide tidak mengubah slide lain.
    expect(all.items[0].slideLayers!["2"].elements[0]).not.toBe(all.items[0].slideLayers!["0"].elements[0]);

    const cleared = applySlideLayer(all, { kind: "item", itemId: 10, index: 1 }, null);
    expect(Object.keys(cleared.items[0].slideLayers!)).toEqual(["0", "2"]);

    const cover = applySlideLayer(input, { kind: "cover" }, layer);
    expect(cover.coverLayer?.elements).toHaveLength(2);
    expect(applySlideLayer(cover, { kind: "closing" }, layer).closingLayer?.hideText).toBe(true);
  });

  it("resolves media and drops missing media", () => {
    const resolved = resolveLayer(storedLayer(layer), (id) => (id === 5 ? { kind: "image", src: "file5", dim: 0 } : null));
    expect(resolved?.elements[1].media?.src).toBe("file5");
    const missing = resolveLayer({ hideText: false, elements: [layer.elements[1]] }, () => null);
    expect(missing).toBeUndefined();
  });
});
