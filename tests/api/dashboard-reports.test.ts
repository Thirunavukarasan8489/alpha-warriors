import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as dashboardGET } from "@/app/api/dashboard/route";
import { GET as duesGET } from "@/app/api/dues/route";
import { GET as reportGET } from "@/app/api/reports/[name]/route";
import { Payment, Invoice, Member, Membership, Plan } from "@/models";
import { getStartOfMonth, getEndOfDay, getStartOfDay, addDays } from "@/lib/dates";
import { getDeletedMemberIds } from "@/lib/scope";

describe("API /api/dashboard & /api/reports - Number Checks, Soft Delete Exclusion, Branch Scope, RBAC", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupApiTest();
  });

  it("Number checks: Dashboard Monthly Collection equals IST month non-void payments (incl 00:05 IST on 1st)", async () => {
    setTestUser("owner", ctx);

    const monthStart = getStartOfMonth(new Date());
    const todayEnd = getEndOfDay(new Date());
    const deletedIds = await getDeletedMemberIds(ctx.gymA._id.toString());

    const dbPayments = await Payment.find({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: { $nin: deletedIds },
      isVoid: false,
      receivedAt: { $gte: monthStart, $lte: todayEnd },
    });
    const expectedMonthTotal = dbPayments.reduce((sum, p) => sum + p.amount, 0);
    expect(expectedMonthTotal).toBeGreaterThan(0);

    const dashRes = await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"));
    expect(dashRes.status).toBe(200);
    const dashBody = await dashRes.json();

    expect(dashBody.data.stats.monthCollection).toBe(expectedMonthTotal);
  });

  it("Number checks: Dashboard duesTotal matches /api/dues totalDues and /api/reports/dues sum", async () => {
    setTestUser("owner", ctx);

    const [dashRes, duesRes, repRes] = await Promise.all([
      dashboardGET(new NextRequest("http://localhost:3000/api/dashboard")),
      duesGET(new NextRequest("http://localhost:3000/api/dues")),
      reportGET(new NextRequest("http://localhost:3000/api/reports/dues"), {
        params: Promise.resolve({ name: "dues" }),
      }),
    ]);

    expect(dashRes.status).toBe(200);
    expect(duesRes.status).toBe(200);
    expect(repRes.status).toBe(200);

    const dashBody = await dashRes.json();
    const duesBody = await duesRes.json();
    const repBody = await repRes.json();

    const repTotal = repBody.data.rows.reduce((s: number, r: { balance: number }) => s + r.balance, 0);
    expect(dashBody.data.stats.duesTotal).toBe(duesBody.data.totalDues);
    expect(duesBody.data.totalDues).toBe(repTotal);
  });

  it("Number checks: All seeded non-void invoices agree: totalAmount - paidAmount === balance", async () => {
    const invoices = await Invoice.find({ gymId: ctx.gymA._id, status: { $ne: "void" } });
    expect(invoices.length).toBeGreaterThan(10);

    for (const inv of invoices) {
      expect(inv.totalAmount - inv.paidAmount).toBe(inv.balance);
      expect(inv.balance).toBeGreaterThanOrEqual(0);
    }
  });

  it("Soft delete exclusion: Soft-deleted member dues and expiring membership must NOT inflate dashboard totals", async () => {
    setTestUser("owner", ctx);
    const beforeDash = await (await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"))).json();
    const plan = await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" });
    const today = getStartOfDay(new Date());

    // Create a member with dues + expiring membership, then soft-delete them
    const delMember = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-DEL-${Date.now()}`,
      name: "Soft Deleted Due Athlete",
      phone: `91966${Math.floor(1000000 + Math.random() * 9000000)}`,
      isDeleted: true,
    });
    await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: delMember._id,
      planId: plan!._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(today, -28),
      endDate: addDays(today, 2),
      status: "active",
    });
    await Invoice.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: delMember._id,
      invoiceNumber: `INV-DEL-${Date.now()}`,
      items: [{ description: "Monthly", amount: 100000 }],
      totalAmount: 100000,
      paidAmount: 0,
      balance: 100000,
      status: "unpaid",
    });

    const afterDash = await (await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"))).json();
    expect(afterDash.data.stats.duesTotal).toBe(beforeDash.data.stats.duesTotal);
    expect(afterDash.data.stats.expiringIn7Days).toBe(beforeDash.data.stats.expiringIn7Days);
  });

  it("Branch isolation: Manager of Main cannot read Second branch data by passing ?branchId=", async () => {
    setTestUser("manager", ctx);
    const mainDash = await (await dashboardGET(new NextRequest("http://localhost:3000/api/dashboard"))).json();
    const secReq = new NextRequest(`http://localhost:3000/api/dashboard?branchId=${ctx.branchSecond._id}`);
    const secDash = await (await dashboardGET(secReq)).json();

    // Main manager must NOT get Second branch's stats when passing ?branchId=
    expect(secDash.data.stats.monthCollection).toBe(mainDash.data.stats.monthCollection);
  });

  it("Reports RBAC: Receptionist blocked from monthly_revenue (403); Trainer blocked from all financial reports (403)", async () => {
    setTestUser("receptionist", ctx);
    const recAllow = await reportGET(new NextRequest("http://localhost:3000/api/reports/daily_collection"), {
      params: Promise.resolve({ name: "daily_collection" }),
    });
    expect(recAllow.status).toBe(200);

    const recForbid = await reportGET(new NextRequest("http://localhost:3000/api/reports/monthly_revenue"), {
      params: Promise.resolve({ name: "monthly_revenue" }),
    });
    expect(recForbid.status).toBe(403);

    setTestUser("trainer1", ctx);
    const trainerForbid = await reportGET(new NextRequest("http://localhost:3000/api/reports/daily_collection"), {
      params: Promise.resolve({ name: "daily_collection" }),
    });
    expect(trainerForbid.status).toBe(403);
  });
});
