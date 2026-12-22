import { describe, expect, it } from "vitest";
import { THEMES, autoCoverText, parseCoverText, themeById } from "./themes";

describe("themes", () => {
  it("menyediakan 10 tema dengan id unik", () => {
    expect(THEMES).toHaveLength(79);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(79);
    const count = (g: string) => THEMES.filter((t) => t.group === g).length;
    expect(
      [count("klasik"), count("modern"), count("sinema"), count("rohani"), count("galeri"), count("pola"), count("loop"), count("natal"), count("tahunbaru")],
    ).toEqual([10, 10, 5, 8, 14, 10, 10, 6, 6]);
    expect(THEMES.filter((t) => t.animated)).toHaveLength(36);
    for (const t of THEMES) expect(t.id).toMatch(/^[a-z0-9-]+$/);
  });

  it("id tidak dikenal kembali ke tema bawaan", () => {
    expect(themeById("tidak-ada").id).toBe("samudra");
    expect(themeById(null).id).toBe("samudra");
    expect(themeById("fajar").id).toBe("fajar");
  });

  it("sampul otomatis dari judul hasil impor Word", () => {
    expect(autoCoverText("Tata Ibadah · Hari Minggu Bentuk I · Jemaat Contoh")).toBe(
      "Tata Ibadah\n# Hari Minggu Bentuk I\nJemaat Contoh",
    );
    expect(autoCoverText("Ibadah Natal - Jemaat Contoh")).toBe("# Ibadah Natal\nJemaat Contoh");
    expect(autoCoverText("Ibadah Minggu")).toBe("# Ibadah Minggu");
    // tanda hubung di dalam kata tidak memecah judul
    expect(autoCoverText("HUT ke-75")).toBe("# HUT ke-75");
  });

  it("memecah teks sampul menjadi label, judul, dan subjudul", () => {
    expect(parseCoverText("Label\n# Judul\nSub 1\n\nSub 2")).toEqual({
      kicker: ["Label"],
      title: "Judul",
      subtitle: ["Sub 1", "Sub 2"],
    });
    expect(parseCoverText("Judul saja\nSub")).toEqual({ kicker: [], title: "Judul saja", subtitle: ["Sub"] });
  });
});
