import { describe, expect, it } from "vitest";
import { roleKind, splitRole } from "./roles";

describe("simbol peran", () => {
  it("membedakan P, J, dan P+J", () => {
    expect(roleKind("P")).toBe("leader");
    expect(roleKind("J")).toBe("people");
    expect(roleKind("P + J")).toBe("together");
    expect(roleKind("Semua")).toBe("together");
    expect(roleKind("Pnt")).toBe("leader");
  });
  it("memecah baris", () => {
    expect(splitRole("p + j : Amin")).toEqual({ role: "P+J", kind: "together", text: "Amin" });
    expect(splitRole("Pujilah Dia")).toBeNull();
    expect(splitRole("Pujian: bukan peran")).toBeNull();
  });
});
