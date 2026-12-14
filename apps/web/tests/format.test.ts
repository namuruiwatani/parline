import { describe, expect, it } from "vitest";
import {
  formatBillions,
  formatBps,
  formatPct,
  formatUsdCompact,
  shiftIsoDate
} from "../src/lib/format";

describe("web formatting utilities", () => {
  it("formats percentages and basis points cleanly", () => {
    expect(formatPct(4.882, 2)).toBe("4.88%");
    expect(formatPct(null)).toBe("—");
    expect(formatBps(14, true)).toBe("+14.0 bps");
    expect(formatBps(-6.5, true)).toBe("-6.5 bps");
    expect(formatBps(undefined)).toBe("—");
  });

  it("formats compact USD amounts and billions", () => {
    expect(formatUsdCompact(40_806_765_587_446.26)).toBe("$40.81T");
    expect(formatUsdCompact(2_645_000_000)).toBe("$2.65B");
    expect(formatUsdCompact(376_000_000)).toBe("$376.0M");
    expect(formatBillions(3222)).toBe("$3,222B");
  });

  it("shifts ISO calendar dates deterministically in UTC", () => {
    expect(shiftIsoDate("2026-12-11", -7)).toBe("2026-12-04");
    expect(shiftIsoDate("2026-01-02", -5)).toBe("2025-12-28");
  });
});
