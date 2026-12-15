import { describe, it, expect } from "vitest";

describe("Pricing & Admission Fee Business Rules", () => {
  function computeTotalPayable(plan: { durationDays: number; price: number; admissionFee?: number }, discountPaise: number = 0) {
    const isOneMonth = plan.durationDays === 30;
    const admission = isOneMonth ? (plan.admissionFee || 0) : 0;
    const baseTotal = plan.price + admission;
    const clampedDiscount = Math.max(0, Math.min(discountPaise, baseTotal));
    const finalPayable = Math.max(0, baseTotal - clampedDiscount);
    return {
      baseTotal,
      admissionFee: admission,
      discount: clampedDiscount,
      finalPayable,
    };
  }

  it("calculates 1-Month plan as plan price + admission fee - discount", () => {
    const monthlyPlan = { durationDays: 30, price: 90000, admissionFee: 120000 }; // ₹900 + ₹1,200
    const res = computeTotalPayable(monthlyPlan, 0);
    expect(res.admissionFee).toBe(120000);
    expect(res.baseTotal).toBe(210000); // ₹2,100
    expect(res.finalPayable).toBe(210000);
  });

  it("never includes admission fee for non-30-day plans", () => {
    const dailyPlan = { durationDays: 1, price: 10000, admissionFee: 120000 };
    const resDaily = computeTotalPayable(dailyPlan, 0);
    expect(resDaily.admissionFee).toBe(0);
    expect(resDaily.finalPayable).toBe(10000); // ₹100

    const quarterly = { durationDays: 90, price: 240000, admissionFee: 120000 };
    const resQuarterly = computeTotalPayable(quarterly, 0);
    expect(resQuarterly.admissionFee).toBe(0);
    expect(resQuarterly.finalPayable).toBe(240000); // ₹2,400

    const yearly = { durationDays: 365, price: 750000 };
    const resYearly = computeTotalPayable(yearly, 0);
    expect(resYearly.admissionFee).toBe(0);
    expect(resYearly.finalPayable).toBe(750000); // ₹7,500
  });

  it("clamps discount so total payable is never negative", () => {
    const monthlyPlan = { durationDays: 30, price: 90000, admissionFee: 120000 };
    // Discount equal to total
    const resFull = computeTotalPayable(monthlyPlan, 210000);
    expect(resFull.finalPayable).toBe(0);

    // Discount greater than total
    const resOver = computeTotalPayable(monthlyPlan, 300000);
    expect(resOver.finalPayable).toBe(0);
    expect(resOver.discount).toBe(210000);

    // Negative discount is rejected/clamped to 0
    const resNeg = computeTotalPayable(monthlyPlan, -5000);
    expect(resNeg.discount).toBe(0);
    expect(resNeg.finalPayable).toBe(210000);
  });
});
