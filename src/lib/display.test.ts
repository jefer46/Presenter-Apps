import { describe, expect, it } from "vitest";
import { applyDisplay, effectiveOutline, textOutlineCss } from "./display";
import { DEFAULT_SETTINGS } from "./settings";

describe("garis tepi huruf", () => {
  it("tanpa garis tepi bila pengaturan dan butir kosong", () => {
    applyDisplay(DEFAULT_SETTINGS);
    expect(effectiveOutline(null)).toBeNull();
    expect(textOutlineCss({})).toBeNull();
  });

  it("gaya butir menang atas pengaturan, dan bisa mematikannya", () => {
    applyDisplay({ ...DEFAULT_SETTINGS, textOutline: "#000000", textOutlineWidth: 6 });
    expect(textOutlineCss(null)).toBe("0.120em #000000");
    expect(effectiveOutline({ outline: "#ff0000", outlineWidth: 3 })).toEqual({ color: "#ff0000", width: 3 });
    expect(effectiveOutline({ outline: "#ff0000" })).toEqual({ color: "#ff0000", width: 6 });
    expect(textOutlineCss({ outline: "none" })).toBeNull();
    applyDisplay(DEFAULT_SETTINGS);
  });
});
