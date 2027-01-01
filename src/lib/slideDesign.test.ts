import { afterEach, describe, expect, it } from "vitest";
import {
  SONG_DESIGNS,
  TEMPLATE_SAMPLES,
  parseDesign,
  parseSavedDesigns,
  placeTemplate,
  removeSaved,
  resolveDesign,
  resolveTemplate,
  roleTextColor,
  roleVars,
  setDefaultDesign,
  templateElements,
  upsertSaved,
  usesPlainLayout,
} from "./slideDesign";
import { SLIDE_TEMPLATES, TEMPLATE_GROUPS, templateSlots } from "./slideTemplates";
import { applyLayerDesign } from "./slideLayer";
import type { ServiceInput } from "./types";

afterEach(() => setDefaultDesign(null));

describe("slide templates", () => {
  it("offers five templates per group and five song title designs", () => {
    for (const [group] of TEMPLATE_GROUPS) expect(SLIDE_TEMPLATES.filter((x) => x.group === group), group).toHaveLength(5);
    expect(SONG_DESIGNS).toHaveLength(5);
    expect(new Set(SLIDE_TEMPLATES.map((x) => x.id)).size).toBe(25);
  });

  it("lets every drawn colour be changed", () => {
    for (const x of SLIDE_TEMPLATES) {
      const slots = templateSlots(x);
      for (const part of [...x.art, ...x.fields]) expect(slots, `${x.id}: ${part.s}`).toContain(part.s);
    }
  });

  it("keeps every field inside the slide", () => {
    for (const x of SLIDE_TEMPLATES) {
      for (const f of x.fields) expect(f.x + f.w <= 100 && f.y + f.h <= 100, `${x.id}: ${f.f}`).toBe(true);
    }
  });

  it("places the sample texts and applies custom colours", () => {
    for (const x of SLIDE_TEMPLATES) {
      const sample = TEMPLATE_SAMPLES[x.group];
      const tpl = resolveTemplate({ id: x.id, colors: { title: "#123456" } }, sample)!;
      expect(tpl.plain).toBe(false);
      const placed = placeTemplate(tpl, sample, { scale: 1 });
      expect(placed.length, x.id).toBeGreaterThan(1);
      expect(placed.filter((p) => p.s === "title").every((p) => p.color === "#123456")).toBe(true);
    }
  });

  it("shrinks long text instead of dropping it", () => {
    const long = { text: `# KHOTBAH\nTema: ${"Hidup berpengharapan ".repeat(8).trim()}`, layout: "sermon" as const };
    const tpl = resolveTemplate({ id: "khotbah-mimbar" }, long)!;
    const theme = placeTemplate(tpl, long, { scale: 1 }).find((p) => p.f === "theme")!;
    expect(theme.size).toBeLessThan(9);
    expect(theme.text).toBe("Hidup berpengharapan ".repeat(8).trim());
  });

  it("keeps lyrics, verses and liturgy complete on the plain background", () => {
    expect(usesPlainLayout("P: Salam\nJ: Amin", "content", false, false)).toBe(true);
    expect(usesPlainLayout("Besar setia-Mu", null, true, false)).toBe(true);
    expect(usesPlainLayout("Tuhan gembalaku", null, false, true)).toBe(true);
    expect(usesPlainLayout("# Pembacaan Alkitab\nMazmur 23", null, false, false)).toBe(false);
    expect(resolveTemplate({ id: "none" }, { text: "x" })).toBeNull();
  });

  it("turns each field into its own text box", () => {
    const sample = TEMPLATE_SAMPLES.sermon;
    const tpl = resolveTemplate({ id: "khotbah-sorot" }, sample)!;
    let n = 0;
    const boxes = templateElements(placeTemplate(tpl, sample, { scale: 1 }), () => `e${n++}`);
    expect(boxes.map((b) => b.text)).toEqual(["KHOTBAH", "Tuhan Mengasihi Umat-Nya", "Yeremia 31:1-14", "Pdt. Maria Tan"]);
    expect(boxes[1].color).toBe("#ffffff");
  });
});

describe("colours and precedence", () => {
  it("uses slide, then item, then the app default", () => {
    setDefaultDesign({ song: { id: "pita" }, roles: { leader: "#000001", people: "#000002" } });
    const got = resolveDesign(
      { design: { template: { id: "sampul-blok" }, roles: { leader: "#000003" } } },
      { hideText: false, elements: [], design: { song: { id: "garis" }, roles: { together: "#000004" } } },
    );
    expect(got.template?.id).toBe("sampul-blok");
    expect(got.song?.id).toBe("garis");
    expect(got.roles).toEqual({ leader: "#000003", people: "#000002", together: "#000004" });
  });

  it("picks readable letters on a custom role box", () => {
    expect(roleTextColor("leader", { leader: "#ffff00" })).toBe("#111318");
    expect(roleTextColor("leader", { leader: "#200020" })).toBe("#ffffff");
    expect(roleVars({ people: "#ffff00", peopleText: "#ff0000" })).toEqual({ "--role-people-bg": "#ffff00", "--role-people-fg": "#ff0000" });
    expect(roleVars(undefined)).toEqual({});
  });

  it("reads stored designs and drops invalid values", () => {
    expect(parseDesign('{"song":{"id":"pita","colors":{"bar":"#AABBCC","x":"red"}},"roles":{"leader":"blue"}}')).toEqual({
      song: { id: "pita", colors: { bar: "#aabbcc" } },
    });
    expect(parseDesign("rusak")).toBeNull();
  });
});

describe("saved templates", () => {
  const item = { kind: "slide" as const, name: "Natal", id: "sampul-blok", colors: { bg: "#ffffff" } };

  it("adds, updates by name and removes", () => {
    const one = upsertSaved([], item);
    const two = upsertSaved(one, { ...item, name: " natal ", colors: { bg: "#000000" } });
    expect(two).toHaveLength(1);
    expect(two[0].colors.bg).toBe("#000000");
    expect(upsertSaved(two, { ...item, kind: "song", id: "pita" })).toHaveLength(2);
    expect(removeSaved(two, item)).toEqual([]);
  });

  it("survives storage and ignores unknown designs", () => {
    expect(parseSavedDesigns(JSON.stringify([item, { ...item, id: "hilang" }, null]))).toEqual([item]);
    expect(parseSavedDesigns("rusak")).toEqual([]);
  });
});

describe("applyLayerDesign", () => {
  const input = {
    title: "x",
    items: [{ id: 1, kind: "text", title: "a", body: "b", slideLayers: { "0": { hideText: true, elements: [] } } }],
  } as ServiceInput;
  const design = { roles: { leader: "#ff0000" } };

  it("sets one slide or the whole item and keeps the free layer", () => {
    const one = applyLayerDesign(input, { kind: "item", itemId: 1, index: 1 }, design, "slide", 3).items[0].slideLayers!;
    expect(Object.keys(one)).toEqual(["0", "1"]);
    expect(one["0"].design).toBeUndefined();
    const all = applyLayerDesign(input, { kind: "item", itemId: 1, index: 1 }, design, "item", 3);
    expect(all.items[0].slideLayers!["0"]).toEqual({ hideText: true, elements: [], design });
    expect(Object.keys(all.items[0].slideLayers!)).toHaveLength(3);
    const cleared = applyLayerDesign(all, { kind: "item", itemId: 1, index: 1 }, null, "item", 3);
    expect(Object.keys(cleared.items[0].slideLayers!)).toEqual(["0"]);
  });

  it("covers the cover and closing pages", () => {
    expect(applyLayerDesign(input, { kind: "cover" }, design, "slide", 1).coverLayer?.design).toEqual(design);
    expect(applyLayerDesign(input, { kind: "closing" }, null, "slide", 1).closingLayer).toBeNull();
  });
});
