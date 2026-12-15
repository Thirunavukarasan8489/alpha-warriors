import { describe, it, expect } from "vitest";
import {
  resolveEffectiveMembershipStatus,
  isExpiringSoon,
  calculateMemberDisplayStatus,
  STATUS_CONFIG,
} from "@/lib/status";
import { addDays, getStartOfDay } from "@/lib/dates";

describe("lib/status - Membership and Member Status logic", () => {
  it("resolves active membership with past end date to expired dynamically", () => {
    const yesterday = addDays(getStartOfDay(new Date()), -1);
    expect(resolveEffectiveMembershipStatus("active", yesterday)).toBe("expired");

    const tomorrow = addDays(getStartOfDay(new Date()), 1);
    expect(resolveEffectiveMembershipStatus("active", tomorrow)).toBe("active");

    const todayStart = getStartOfDay(new Date());
    expect(resolveEffectiveMembershipStatus("active", todayStart)).toBe("active");
  });

  it("leaves frozen and ended statuses unchanged", () => {
    const pastDate = addDays(getStartOfDay(new Date()), -10);
    expect(resolveEffectiveMembershipStatus("frozen", pastDate)).toBe("frozen");
    expect(resolveEffectiveMembershipStatus("ended", pastDate)).toBe("ended");
  });

  it("checks expiring soon window accurately (default 7 days)", () => {
    const today = getStartOfDay(new Date());
    expect(isExpiringSoon(today, 7)).toBe(true);
    expect(isExpiringSoon(addDays(today, 3), 7)).toBe(true);
    expect(isExpiringSoon(addDays(today, 7), 7)).toBe(true);
    expect(isExpiringSoon(addDays(today, 8), 7)).toBe(false);
    expect(isExpiringSoon(addDays(today, -1), 7)).toBe(false);
  });

  it("computes member display status from latest membership", () => {
    expect(calculateMemberDisplayStatus(null)).toBe("no_plan");
    expect(calculateMemberDisplayStatus(undefined)).toBe("no_plan");

    const today = getStartOfDay(new Date());

    // Active > 7 days away
    expect(
      calculateMemberDisplayStatus({
        status: "active",
        endDate: addDays(today, 15),
      })
    ).toBe("active");

    // Expiring soon (3 days away)
    expect(
      calculateMemberDisplayStatus({
        status: "active",
        endDate: addDays(today, 3),
      })
    ).toBe("expiring");

    // Expired
    expect(
      calculateMemberDisplayStatus({
        status: "active",
        endDate: addDays(today, -2),
      })
    ).toBe("expired");

    // Frozen
    expect(
      calculateMemberDisplayStatus({
        status: "frozen",
        endDate: addDays(today, 10),
      })
    ).toBe("frozen");

    // Ended
    expect(
      calculateMemberDisplayStatus({
        status: "ended",
        endDate: today,
      })
    ).toBe("ended");
  });

  it("provides color and label config for all display statuses", () => {
    const statuses = ["active", "expiring", "expired", "frozen", "ended", "no_plan"] as const;
    statuses.forEach((st) => {
      expect(STATUS_CONFIG[st]).toBeDefined();
      expect(STATUS_CONFIG[st].label).toBeTruthy();
      expect(STATUS_CONFIG[st].colorClass).toBeTruthy();
    });
  });
});
