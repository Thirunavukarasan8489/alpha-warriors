import { describe, it, expect } from "vitest";
import {
  formatDate,
  formatTime,
  formatDateTime,
  toInputDateString,
  addDays,
  getStartOfDay,
  getEndOfDay,
  getStartOfMonth,
  diffInDays,
  getTodayStartEndUTC,
} from "@/lib/dates";

describe("lib/dates - Indian Standard Time (Asia/Kolkata) helpers", () => {
  it("formats dates in en-IN format", () => {
    const d = new Date("2026-11-14T00:00:00.000Z");
    const formatted = formatDate(d);
    expect(formatted).toMatch(/14\s+Nov\s+2026/);
    expect(formatDate(null)).toBe("—");
    expect(formatDate("invalid")).toBe("—");

    expect(formatTime(d)).toMatch(/(AM|PM)/i);
    expect(formatTime(null)).toBe("—");
    expect(formatTime("invalid")).toBe("—");

    expect(formatDateTime(d)).toMatch(/2026/);
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime("invalid")).toBe("—");

    const { start, end } = getTodayStartEndUTC();
    expect(start).toBeInstanceOf(Date);
    expect(end).toBeInstanceOf(Date);
    expect(end.getTime()).toBeGreaterThan(start.getTime());
  });

  it("adds days correctly for plan durations (1, 7, 30, 90, 182, 365)", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    expect(addDays(base, 1).getUTCDate()).toBe(2);
    expect(addDays(base, 7).getUTCDate()).toBe(8);
    expect(addDays(base, 30).getUTCDate()).toBe(31);
    expect(addDays(base, 90).getUTCMonth()).toBe(3); // April
  });

  it("handles leap year date addition", () => {
    const leapStart = new Date("2028-02-28T00:00:00.000Z");
    expect(addDays(leapStart, 1).getUTCDate()).toBe(29);
    expect(addDays(leapStart, 2).getUTCDate()).toBe(1);
  });

  it("computes start of day in Asia/Kolkata timezone", () => {
    // 2026-11-14 in IST: midnight is 2026-11-13T18:30:00.000Z in UTC
    const d = new Date("2026-11-14T10:00:00.000Z");
    const start = getStartOfDay(d);
    expect(start.toISOString()).toBe("2026-11-13T18:30:00.000Z");
  });

  it("computes end of day in Asia/Kolkata timezone", () => {
    const d = new Date("2026-11-14T10:00:00.000Z");
    const end = getEndOfDay(d);
    expect(end.toISOString()).toBe("2026-11-14T18:29:59.999Z");
  });

  it("computes start of month in Asia/Kolkata timezone across boundaries", () => {
    // 1st of month at 00:10 IST on Nov 1 is Oct 31 18:40 UTC
    const novFirst = new Date("2026-10-31T18:40:00.000Z");
    const novStart = getStartOfMonth(novFirst);
    expect(novStart.toISOString()).toBe("2026-10-31T18:30:00.000Z");

    // Last day of month at 23:50 IST
    const novLast = new Date("2026-11-30T18:20:00.000Z");
    const novMonthStart = getStartOfMonth(novLast);
    expect(novMonthStart.toISOString()).toBe("2026-10-31T18:30:00.000Z");

    // December to January year boundary
    const janFirst = new Date("2027-01-01T04:00:00.000Z");
    const janStart = getStartOfMonth(janFirst);
    expect(janStart.toISOString()).toBe("2026-12-31T18:30:00.000Z");
  });

  it("calculates difference in days accurately", () => {
    const d1 = new Date("2026-11-14T00:00:00.000Z");
    const d2 = new Date("2026-11-07T00:00:00.000Z");
    expect(diffInDays(d1, d2)).toBe(7);
  });

  it("generates input date string YYYY-MM-DD", () => {
    const d = new Date("2026-11-14T12:00:00.000Z");
    expect(toInputDateString(d)).toBe("2026-11-14");
    expect(toInputDateString(null)).toBe("");
  });
});
