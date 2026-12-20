import { describe, expect, it } from "vitest";
import { renameSongTitle } from "./service";
import type { ServiceInput } from "./types";

describe("renameSongTitle", () => {
  it("renames every song item showing the same title and keeps the 'Menyanyi' prefix", () => {
    const input: ServiceInput = {
      title: "Ibadah",
      items: [
        { kind: "song", title: "Menyanyi Kasih Bapa", body: "" },
        { kind: "song", title: "kasih bapa", body: "" },
        { kind: "song", title: "Kasih Lain", body: "" },
        { kind: "text", title: "Kasih Bapa", body: "" },
      ],
    };
    const out = renameSongTitle(input, "Kasih Bapa", "Kasih Bapa Baru");
    expect(out.items.map((i) => i.title)).toEqual(["Menyanyi Kasih Bapa Baru", "Kasih Bapa Baru", "Kasih Lain", "Kasih Bapa"]);
    expect(renameSongTitle(input, "Kasih Bapa", "  ")).toBe(input);
  });
});
