import { describe, expect, it } from "vitest";
import { liveSceneKey, parseMs, parseSceneEffect, parseTextEffect } from "./transitions";
import type { LiveSlide, LiveState } from "./types";

const slide = (text: string, extra: Partial<LiveSlide> = {}): LiveSlide => ({ label: "", title: "", text, ...extra });

describe("transitions", () => {
  it("parses stored values with fallbacks", () => {
    expect(parseTextEffect("zoom", "fade")).toBe("zoom");
    expect(parseTextEffect("spin", "fade")).toBe("fade");
    expect(parseTextEffect(undefined, "none")).toBe("none");
    expect(parseSceneEffect("dip", "fade")).toBe("dip");
    expect(parseSceneEffect("", "fade")).toBe("fade");
    expect(parseMs("800", 400)).toBe(800);
    expect(parseMs("9", 400)).toBe(100);
    expect(parseMs("99999", 400)).toBe(2500);
    expect(parseMs("abc", 400)).toBe(400);
    expect(parseMs(undefined, 400)).toBe(400);
  });

  it("keeps the scene while only the text changes", () => {
    const a: LiveState = { mode: "normal", slide: slide("Bait 1") };
    const b: LiveState = { mode: "normal", slide: slide("Bait 2") };
    expect(liveSceneKey(a, "classic")).toBe(liveSceneKey(b, "classic"));
  });

  it("changes the scene for theme, layout, background and mode", () => {
    const base: LiveState = { mode: "normal", slide: slide("x") };
    const key = liveSceneKey(base, "classic");
    expect(liveSceneKey({ ...base, slide: slide("x", { theme: "aurora" }) }, "classic")).not.toBe(key);
    expect(liveSceneKey({ ...base, slide: slide("x", { layout: "cover" }) }, "classic")).not.toBe(key);
    expect(
      liveSceneKey({ ...base, slide: slide("x", { background: { kind: "image", src: "a.jpg", dim: 40 } }) }, "classic"),
    ).not.toBe(key);
    expect(liveSceneKey({ ...base, mode: "black" }, "classic")).toBe("black");
    expect(liveSceneKey({ ...base, mode: "logo" }, "classic")).toBe("logo");
    expect(liveSceneKey({ ...base, mode: "clear" }, "classic")).not.toBe(key);
  });
});
