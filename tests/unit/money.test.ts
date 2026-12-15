import { describe, it, expect } from "vitest";
import { formatPaise, rupeesToPaise, paiseToRupees } from "@/lib/money";

describe("lib/money - Integer paise and INR formatting", () => {
  it("converts rupees string to integer paise without float errors", () => {
    expect(rupeesToPaise("100")).toBe(10000);
    expect(rupeesToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise("0.10")).toBe(10);
    expect(rupeesToPaise("0.20")).toBe(20);
    expect(rupeesToPaise("1500")).toBe(150000);
    expect(rupeesToPaise("₹2,100")).toBe(210000);
    expect(rupeesToPaise("")).toBe(0);
    expect(rupeesToPaise("invalid")).toBe(0);
  });

  it("converts numbers to paise", () => {
    expect(rupeesToPaise(100)).toBe(10000);
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0)).toBe(0);
    expect(rupeesToPaise(NaN)).toBe(0);
  });

  it("converts paise to rupees", () => {
    expect(paiseToRupees(10000)).toBe(100);
    expect(paiseToRupees(1999)).toBe(19.99);
    expect(paiseToRupees(0)).toBe(0);
    expect(paiseToRupees(NaN)).toBe(0);
  });

  it("formats integer paise to Indian currency formatting", () => {
    expect(formatPaise(100000)).toBe("₹1,000");
    expect(formatPaise(10000000)).toBe("₹1,00,000");
    expect(formatPaise(210000)).toBe("₹2,100");
    expect(formatPaise(0)).toBe("₹0");
    expect(formatPaise(123456700)).toBe("₹12,34,567");
  });

  it("formats fractional paise with decimals when requested or present", () => {
    expect(formatPaise(10050)).toBe("₹100.50");
    expect(formatPaise(10000, true)).toBe("₹100.00");
  });

  it("handles null, undefined, or NaN gracefully", () => {
    expect(formatPaise(null as unknown as number)).toBe("₹0");
    expect(formatPaise(undefined as unknown as number)).toBe("₹0");
    expect(formatPaise(NaN)).toBe("₹0");
  });
});
