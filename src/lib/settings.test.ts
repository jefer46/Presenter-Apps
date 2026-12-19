import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings";

describe("parseSettings", () => {
  it("memakai nilai bawaan bila kosong", () => {
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS);
  });
  it("membaca dan membatasi nilai", () => {
    const s = parseSettings({
      output_monitor: "\\\\.\\DISPLAY2",
      output_autostart: "off",
      single_screen: "fullscreen",
      logo_media_id: "7",
      church_name: "Jemaat Contoh",
      text_scale: "3",
      transition: "none",
      lyric_lines: "1",
      default_theme: "tidak-ada",
    });
    expect(s.outputMonitor).toBe("\\\\.\\DISPLAY2");
    expect(s.outputAutostart).toBe(false);
    expect(s.singleScreen).toBe("fullscreen");
    expect(s.logoMediaId).toBe(7);
    expect(s.churchName).toBe("Jemaat Contoh");
    expect(s.textScale).toBe(1.4);
    expect(s.transition).toBe("none");
    expect(s.lyricLines).toBe(2);
    expect(s.defaultTheme).toBe(DEFAULT_SETTINGS.defaultTheme);
  });
  it("mengabaikan angka yang tidak sah", () => {
    const s = parseSettings({ logo_media_id: "abc", text_scale: "x", lyric_lines: "" });
    expect(s.logoMediaId).toBeNull();
    expect(s.textScale).toBe(1);
  });
});
