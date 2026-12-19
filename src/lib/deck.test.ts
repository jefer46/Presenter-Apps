import { describe, expect, it } from "vitest";
import { songCodeOf, songDisplayTitle } from "./deck";
describe("judul lagu di slide lirik", () => {
  it("membuang kata menyanyi", () => {
    expect(songDisplayTitle("Menyanyi: Tak Kita Menyerahkan")).toBe("Tak Kita Menyerahkan");
    expect(songDisplayTitle("Nyanyian Pujilah Dia")).toBe("Pujilah Dia");
    expect(songDisplayTitle("Tuntun Aku, Tuhan Allah")).toBe("Tuntun Aku, Tuhan Allah");
  });
  it("mengambil nomor lagu dari keterangan", () => {
    expect(songCodeOf("KJ 450:1-5")).toBe("KJ 450");
    expect(songCodeOf("NKB 207 · Nyanyian Penutup")).toBe("NKB 207");
    expect(songCodeOf("nnbt. No. 1")).toBe("NNBT 1");
    expect(songCodeOf("Saat Teduh")).toBeUndefined();
  });
});
