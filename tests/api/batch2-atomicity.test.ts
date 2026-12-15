import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { POST as membersPOST } from "@/app/api/members/route";
import { POST as membershipsPOST } from "@/app/api/memberships/route";
import { POST as upgradePOST } from "@/app/api/memberships/[id]/upgrade/route";
import { POST as salesPOST } from "@/app/api/sales/route";
import { GET as payrollGET } from "@/app/api/payroll/route";
import { POST as payrollPayPOST } from "@/app/api/payroll/[id]/pay/route";
import {
  Member,
  Membership,
  Invoice,
  Payment,
  Plan,
  Product,
  Sale,
  PayrollRun,
  Expense,
} from "@/models";
import type { IPlan } from "@/models/Plan";
import { getStartOfDay, addDays } from "@/lib/dates";

describe("Batch 2 (B-015): Multi-document write rollback / atomicity tests", () => {
  let ctx: TestContext;
  let plan1Month: IPlan;
  let plan3Months: IPlan;

  beforeAll(async () => {
    ctx = await setupApiTest();
    plan1Month = (await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" }))!;
    plan3Months = (await Plan.findOne({ gymId: ctx.gymA._id, name: "3 Months Plan" }))!;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("POST /api/members rolls back Member & Membership if Invoice.create fails", async () => {
    setTestUser("owner", ctx);
    const uniquePhone = `91961${Math.floor(1000000 + Math.random() * 9000000)}`;
    const beforeMembers = await Member.countDocuments({ gymId: ctx.gymA._id });
    const beforeMs = await Membership.countDocuments({ gymId: ctx.gymA._id });
    const beforeInv = await Invoice.countDocuments({ gymId: ctx.gymA._id });

    vi.spyOn(Invoice, "create").mockRejectedValueOnce(new Error("Forced Invoice failure"));

    const res = await membersPOST(
      new NextRequest("http://localhost:3000/api/members", {
        method: "POST",
        body: JSON.stringify({
          name: "Rollback Member Test",
          phone: uniquePhone,
          planId: plan1Month._id.toString(),
          firstPaymentAmount: plan1Month.price,
          firstPaymentModes: [{ mode: "cash", amount: plan1Month.price }],
        }),
      })
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    expect(await Member.findOne({ gymId: ctx.gymA._id, phone: uniquePhone })).toBeNull();
    expect(await Member.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeMembers);
    expect(await Membership.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeMs);
    expect(await Invoice.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeInv);
  });

  it("POST /api/members rolls back Member, Membership, & Invoice if Payment.create fails", async () => {
    setTestUser("owner", ctx);
    const uniquePhone = `91962${Math.floor(1000000 + Math.random() * 9000000)}`;
    const beforeMembers = await Member.countDocuments({ gymId: ctx.gymA._id });
    const beforeMs = await Membership.countDocuments({ gymId: ctx.gymA._id });
    const beforeInv = await Invoice.countDocuments({ gymId: ctx.gymA._id });

    vi.spyOn(Payment, "create").mockRejectedValueOnce(new Error("Forced Payment failure"));

    const res = await membersPOST(
      new NextRequest("http://localhost:3000/api/members", {
        method: "POST",
        body: JSON.stringify({
          name: "Rollback Payment Test",
          phone: uniquePhone,
          planId: plan1Month._id.toString(),
          firstPaymentAmount: plan1Month.price,
          firstPaymentModes: [{ mode: "upi", amount: plan1Month.price }],
        }),
      })
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    expect(await Member.findOne({ gymId: ctx.gymA._id, phone: uniquePhone })).toBeNull();
    expect(await Member.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeMembers);
    expect(await Membership.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeMs);
    expect(await Invoice.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeInv);
  });

  it("POST /api/memberships (renew) rolls back Membership & Invoice if Payment.create fails", async () => {
    setTestUser("owner", ctx);
    const member = await Member.findOne({ gymId: ctx.gymA._id, isDeleted: false });
    const beforeMs = await Membership.countDocuments({ gymId: ctx.gymA._id, memberId: member!._id });
    const beforeInv = await Invoice.countDocuments({ gymId: ctx.gymA._id, memberId: member!._id });

    vi.spyOn(Payment, "create").mockRejectedValueOnce(new Error("Forced Renew Payment failure"));

    const res = await membershipsPOST(
      new NextRequest("http://localhost:3000/api/memberships", {
        method: "POST",
        body: JSON.stringify({
          memberId: member!._id.toString(),
          planId: plan1Month._id.toString(),
          firstPaymentAmount: plan1Month.price,
          firstPaymentModes: [{ mode: "cash", amount: plan1Month.price }],
        }),
      })
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    expect(await Membership.countDocuments({ gymId: ctx.gymA._id, memberId: member!._id })).toBe(beforeMs);
    expect(await Invoice.countDocuments({ gymId: ctx.gymA._id, memberId: member!._id })).toBe(beforeInv);
  });

  it("POST /api/memberships/[id]/upgrade restores old membership and cleans up new membership if Invoice.create fails", async () => {
    setTestUser("owner", ctx);
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-UPGRB-${Date.now()}`,
      name: "Upgrade Rollback Member",
      phone: `91963${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    const origEnd = addDays(todayStart, 15);
    const oldMs = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: member._id,
      planId: plan1Month._id,
      planName: plan1Month.name,
      durationDays: plan1Month.durationDays,
      price: plan1Month.price,
      taxPercent: 18,
      discount: 0,
      finalAmount: plan1Month.price,
      startDate: addDays(todayStart, -15),
      endDate: origEnd,
      status: "active",
    });

    vi.spyOn(Invoice, "create").mockRejectedValueOnce(new Error("Forced Upgrade Invoice failure"));

    const res = await upgradePOST(
      new NextRequest(`http://localhost:3000/api/memberships/${oldMs._id}/upgrade`, {
        method: "POST",
        body: JSON.stringify({ newPlanId: plan3Months._id.toString() }),
      }),
      { params: Promise.resolve({ id: oldMs._id.toString() }) }
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    const restoredOld = await Membership.findById(oldMs._id);
    expect(restoredOld?.status).toBe("active");
    expect(new Date(restoredOld!.endDate).getTime()).toBe(origEnd.getTime());
    expect(await Membership.countDocuments({ memberId: member._id })).toBe(1);
    expect(await Invoice.countDocuments({ memberId: member._id })).toBe(0);
  });

  it("POST /api/sales restores Product stock if Sale.create fails", async () => {
    setTestUser("owner", ctx);
    const prod = await Product.findOne({ gymId: ctx.gymA._id, name: /Whey/ });
    const initialStock = prod!.stock;
    const beforePayCount = await Payment.countDocuments({ gymId: ctx.gymA._id });

    vi.spyOn(Sale, "create").mockRejectedValueOnce(new Error("Forced Sale failure"));

    const res = await salesPOST(
      new NextRequest("http://localhost:3000/api/sales", {
        method: "POST",
        body: JSON.stringify({
          items: [{ productId: prod!._id.toString(), quantity: 2 }],
          guestName: "Rollback Guest",
          paymentModes: [{ mode: "cash", amount: prod!.price * 2 }],
        }),
      })
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    const afterProd = await Product.findById(prod!._id);
    expect(afterProd?.stock).toBe(initialStock);
    expect(await Payment.countDocuments({ gymId: ctx.gymA._id })).toBe(beforePayCount);
  });

  it("POST /api/payroll/[id]/pay removes Expense and preserves draft status if PayrollRun update fails", async () => {
    setTestUser("owner", ctx);
    const payRes = await payrollGET(new NextRequest("http://localhost:3000/api/payroll?month=2027-02"));
    expect(payRes.status).toBe(200);
    const payBody = await payRes.json();
    const draftRun = payBody.data.runs.find((r: { status: string; netPay: number }) => r.status === "draft" && r.netPay > 0);
    expect(draftRun).toBeDefined();

    const beforeExpCount = await Expense.countDocuments({ gymId: ctx.gymA._id });
    vi.spyOn(PayrollRun, "findOneAndUpdate").mockRejectedValueOnce(new Error("Forced Payroll lock failure"));

    const res = await payrollPayPOST(
      new NextRequest(`http://localhost:3000/api/payroll/${draftRun.id}/pay`, { method: "POST" }),
      { params: Promise.resolve({ id: draftRun.id }) }
    );
    expect(res.status).toBeGreaterThanOrEqual(500);

    expect(await Expense.countDocuments({ gymId: ctx.gymA._id })).toBe(beforeExpCount);
    const unchangedRun = await PayrollRun.findById(draftRun.id);
    expect(unchangedRun?.status).toBe("draft");
  });
});
