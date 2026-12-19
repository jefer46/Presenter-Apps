import { describe, expect, it } from "vitest";
import { formatRemaining, untilClock } from "./time";

describe("formatRemaining", () => {
  it("menampilkan menit:detik dan membulatkan ke atas", () => {
    expect(formatRemaining(5 * 60_000)).toBe("05:00");
    expect(formatRemaining(61_001)).toBe("01:02");
    expect(formatRemaining(999)).toBe("00:01");
  });
  it("tidak negatif dan menampilkan jam bila perlu", () => {
    expect(formatRemaining(-3000)).toBe("00:00");
    expect(formatRemaining(3_723_000)).toBe("1:02:03");
  });
});

describe("untilClock", () => {
  const now = new Date(2026, 7, 2, 8, 30, 0);
  it("jam nanti di hari yang sama", () => {
    expect(untilClock("09:00", now)).toBe(new Date(2026, 7, 2, 9, 0, 0).getTime());
    expect(untilClock(" 8:45 ", now)).toBe(new Date(2026, 7, 2, 8, 45, 0).getTime());
  });
  it("jam yang sudah lewat berarti besok", () => {
    expect(untilClock("08:30", now)).toBe(new Date(2026, 7, 3, 8, 30, 0).getTime());
  });
  it("menolak format salah", () => {
    expect(untilClock("9", now)).toBeNull();
    expect(untilClock("jam 9", now)).toBeNull();
  });
});
