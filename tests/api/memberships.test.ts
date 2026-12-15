import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { POST as renewPOST } from "@/app/api/memberships/route";
import { POST as freezePOST } from "@/app/api/memberships/[id]/freeze/route";
import { POST as resumePOST } from "@/app/api/memberships/[id]/resume/route";
import { POST as extendPOST } from "@/app/api/memberships/[id]/extend/route";
import { POST as upgradePOST } from "@/app/api/memberships/[id]/upgrade/route";
import { POST as endPOST } from "@/app/api/memberships/[id]/end/route";
import { Member, Plan, Membership, AuditLog, Invoice } from "@/models";
import { getStartOfDay, addDays } from "@/lib/dates";

describe("API /api/memberships - Renew, Freeze, Resume, Extend, Upgrade, Terminate & Role Matrix", () => {
  let ctx: TestContext;
  let plan1Month: { _id: { toString(): string }; price: number; durationDays: number };
  let plan3Months: { _id: { toString(): string }; price: number; durationDays: number };

  beforeAll(async () => {
    ctx = await setupApiTest();
    plan1Month = (await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" }))!;
    plan3Months = (await Plan.findOne({ gymId: ctx.gymA._id, name: "3 Months Plan" }))!;
  });

  it("forbids Trainer from renewing a membership (403)", async () => {
    setTestUser("trainer1", ctx);
    const member = await Member.findOne({ gymId: ctx.gymA._id, isDeleted: false });
    const req = new NextRequest("http://localhost:3000/api/memberships", {
      method: "POST",
      body: JSON.stringify({
        memberId: member!._id.toString(),
        planId: plan1Month._id.toString(),
      }),
    });
    const res = await renewPOST(req);
    expect(res.status).toBe(403);
  });

  it("renews an active membership starting day after old endDate with renewedFromId, and expired membership starting today", async () => {
    setTestUser("receptionist", ctx);
    const todayStart = getStartOfDay(new Date());

    // 1. Active member
    const activeMember = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-REN1-${Date.now()}`,
      name: "Renew Active Test",
      phone: `91971${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    const futureEnd = addDays(todayStart, 10);
    const oldActiveMs = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: activeMember._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(todayStart, -20),
      endDate: futureEnd,
      status: "active",
    });

    const req1 = new NextRequest("http://localhost:3000/api/memberships", {
      method: "POST",
      body: JSON.stringify({
        memberId: activeMember._id.toString(),
        planId: plan1Month._id.toString(),
      }),
    });
    const res1 = await renewPOST(req1);
    expect(res1.status).toBe(201);
    const body1 = await res1.json();
    const renewed1 = await Membership.findById(body1.data.membershipId);
    expect(renewed1?.renewedFromId?.toString()).toBe(oldActiveMs._id.toString());
    expect(new Date(renewed1!.startDate).getTime()).toBe(addDays(futureEnd, 1).getTime());

    // 2. Expired member -> starts today
    const expiredMember = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-REN2-${Date.now()}`,
      name: "Renew Expired Test",
      phone: `91972${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: expiredMember._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(todayStart, -45),
      endDate: addDays(todayStart, -15),
      status: "expired",
    });

    const req2 = new NextRequest("http://localhost:3000/api/memberships", {
      method: "POST",
      body: JSON.stringify({
        memberId: expiredMember._id.toString(),
        planId: plan1Month._id.toString(),
      }),
    });
    const res2 = await renewPOST(req2);
    expect(res2.status).toBe(201);
    const body2 = await res2.json();
    const renewed2 = await Membership.findById(body2.data.membershipId);
    expect(new Date(renewed2!.startDate).getTime()).toBe(todayStart.getTime());
  });

  it("freezes and resumes membership shifting endDate by exact frozen days", async () => {
    setTestUser("receptionist", ctx);
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-FRZ-${Date.now()}`,
      name: "Freeze Resume Test",
      phone: `91973${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    const initialEnd = addDays(todayStart, 20);
    const ms = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: member._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(todayStart, -10),
      endDate: initialEnd,
      status: "active",
    });

    const freezeStartStr = addDays(todayStart, -5).toISOString();
    const fReq = new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/freeze`, {
      method: "POST",
      body: JSON.stringify({ startDate: freezeStartStr, reason: "Out of station" }),
    });
    const fRes = await freezePOST(fReq, { params: Promise.resolve({ id: ms._id.toString() }) });
    expect(fRes.status).toBe(200);

    const rReq = new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/resume`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    const rRes = await resumePOST(rReq, { params: Promise.resolve({ id: ms._id.toString() }) });
    expect(rRes.status).toBe(200);
    const rBody = await rRes.json();
    expect(rBody.data.daysFrozen).toBe(5);
    expect(new Date(rBody.data.newEndDate).getTime()).toBe(addDays(initialEnd, 5).getTime());
  });

  it("extend requires reason (422 if missing), restricts receptionist (403), and shifts endDate", async () => {
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-EXT-${Date.now()}`,
      name: "Extend Test",
      phone: `91974${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    const ms = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: member._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: todayStart,
      endDate: addDays(todayStart, 30),
      status: "active",
    });

    setTestUser("receptionist", ctx);
    const forbidRes = await extendPOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/extend`, {
        method: "POST",
        body: JSON.stringify({ days: 5, reason: "Holiday" }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(forbidRes.status).toBe(403);

    setTestUser("manager", ctx);
    const badRes = await extendPOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/extend`, {
        method: "POST",
        body: JSON.stringify({ days: 5, reason: "" }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(badRes.status).toBe(422);

    const okRes = await extendPOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/extend`, {
        method: "POST",
        body: JSON.stringify({ days: 7, reason: "Gym maintenance closure" }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(new Date(okBody.data.endDate).getTime()).toBe(addDays(todayStart, 37).getTime());
  });

  it("upgrade calculates unused credit accurately (middle day) and creates AuditLog", async () => {
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-UPG-${Date.now()}`,
      name: "Upgrade Test",
      phone: `91975${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    // Paid ₹1,000 for 30 days, 15 days left -> credit = 50000 paise (₹500)
    const ms = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: member._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: addDays(todayStart, -15),
      endDate: addDays(todayStart, 15),
      status: "active",
    });

    setTestUser("receptionist", ctx);
    const forbidRes = await upgradePOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/upgrade`, {
        method: "POST",
        body: JSON.stringify({ newPlanId: plan3Months._id.toString() }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(forbidRes.status).toBe(403);

    setTestUser("owner", ctx);
    const okRes = await upgradePOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/upgrade`, {
        method: "POST",
        body: JSON.stringify({ newPlanId: plan3Months._id.toString() }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.data.creditAmount).toBe(50000); // ₹500
    expect(okBody.data.payableAmount).toBe(plan3Months.price - 50000); // ₹2,700 - ₹500 = ₹2,200

    const inv = await Invoice.findById(okBody.data.invoiceId);
    expect(inv?.totalAmount).toBe(220000);

    const audit = await AuditLog.findOne({ targetId: ms._id.toString(), action: "UPGRADE_MEMBERSHIP" });
    expect(audit).toBeDefined();
  });

  it("terminate ends membership today and writes AuditLog", async () => {
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-END-${Date.now()}`,
      name: "Terminate Test",
      phone: `91976${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    const ms = await Membership.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberId: member._id,
      planId: plan1Month._id,
      planName: "1 Month Plan",
      durationDays: 30,
      price: 100000,
      taxPercent: 18,
      discount: 0,
      finalAmount: 100000,
      startDate: todayStart,
      endDate: addDays(todayStart, 20),
      status: "active",
    });

    setTestUser("receptionist", ctx);
    const forbidRes = await endPOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/end`, {
        method: "POST",
        body: JSON.stringify({ reason: "Relocated" }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(forbidRes.status).toBe(403);

    setTestUser("owner", ctx);
    const okRes = await endPOST(
      new NextRequest(`http://localhost:3000/api/memberships/${ms._id}/end`, {
        method: "POST",
        body: JSON.stringify({ reason: "Relocated to another city" }),
      }),
      { params: Promise.resolve({ id: ms._id.toString() }) }
    );
    expect(okRes.status).toBe(200);
    const updated = await Membership.findById(ms._id);
    expect(updated?.status).toBe("ended");
    expect(new Date(updated!.endDate).getTime()).toBe(todayStart.getTime());

    const audit = await AuditLog.findOne({ targetId: ms._id.toString(), action: "END_MEMBERSHIP" });
    expect(audit).toBeDefined();
  });
});
