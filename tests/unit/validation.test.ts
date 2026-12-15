import { describe, it, expect } from "vitest";
import {
  sanitizePhone,
  phoneSchema,
  planSchema,
  collectPaymentSchema,
  createMemberSchema,
  extendMembershipSchema,
  voidPaymentSchema,
} from "@/lib/validation";

describe("lib/validation - Zod Schemas & Input Sanitization", () => {
  it("normalizes Indian phone numbers with +91, spaces, dashes, and 10-digit formats", () => {
    expect(sanitizePhone("9876543210")).toBe("919876543210");
    expect(sanitizePhone("+91 98765-43210")).toBe("919876543210");
    expect(sanitizePhone("09876543210")).toBe("919876543210");

    expect(phoneSchema.safeParse("9876543210").success).toBe(true);
    expect(phoneSchema.parse("+91 98765-43210")).toBe("919876543210");
    expect(phoneSchema.parse("09876543210")).toBe("919876543210");
    expect(phoneSchema.safeParse("12345").success).toBe(false);
  });

  it("rejects negative prices, fractional paise, and zero duration in planSchema", () => {
    expect(
      planSchema.safeParse({ name: "Monthly", durationDays: 30, price: 100000 }).success
    ).toBe(true);

    expect(
      planSchema.safeParse({ name: "Bad", durationDays: 0, price: 100000 }).success
    ).toBe(false);

    expect(
      planSchema.safeParse({ name: "Neg", durationDays: 30, price: -100 }).success
    ).toBe(false);

    expect(
      planSchema.safeParse({ name: "Float", durationDays: 30, price: 100.5 }).success
    ).toBe(false);
  });

  it("guards against NoSQL injection objects ($ne, $gt) across schemas", () => {
    const injectionObj = { $ne: null };
    expect(
      createMemberSchema.safeParse({
        name: injectionObj,
        phone: "9876543210",
        planId: "plan1",
      }).success
    ).toBe(false);

    expect(
      collectPaymentSchema.safeParse({
        memberId: injectionObj,
        invoiceId: "inv1",
        amount: 10000,
        modes: [{ mode: "cash", amount: 10000 }],
      }).success
    ).toBe(false);
  });

  it("requires reasons for extend and void actions", () => {
    expect(extendMembershipSchema.safeParse({ days: 5, reason: "" }).success).toBe(false);
    expect(extendMembershipSchema.safeParse({ days: 5, reason: "Holiday closure" }).success).toBe(true);
    expect(voidPaymentSchema.safeParse({ reason: "" }).success).toBe(false);
  });
});
