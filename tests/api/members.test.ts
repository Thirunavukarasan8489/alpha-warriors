import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as membersGET, POST as membersPOST } from "@/app/api/members/route";
import { GET as memberDetailGET, DELETE as memberDetailDELETE } from "@/app/api/members/[id]/route";
import { Member, Plan, Invoice, AuditLog } from "@/models";
import type { IPlan } from "@/models/Plan";

describe("API /api/members - Member Directory, Trainer Scoping, Atomicity, and RBAC", () => {
  let ctx: TestContext;
  let coachMikeMemberId: string;
  let coachSarahMemberId: string;
  let generalFloorMemberId: string;
  let plan1Month: IPlan;

  beforeAll(async () => {
    ctx = await setupApiTest();

    const mikeMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer1._id, isDeleted: false });
    coachMikeMemberId = mikeMember!._id.toString();

    const sarahMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer2._id, isDeleted: false });
    coachSarahMemberId = sarahMember!._id.toString();

    const gfMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: null, isDeleted: false });
    generalFloorMemberId = gfMember!._id.toString();

    plan1Month = (await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" }))!;
  });

  it("Trainer scope: Coach Mike sees his own and General Floor members, but NOT Coach Sarah's members", async () => {
    setTestUser("trainer1", ctx);
    const req = new NextRequest("http://localhost:3000/api/members?limit=100");
    const res = await membersGET(req);
    expect(res.status).toBe(200);

    const body = await res.json();
    const memberIds = body.data.map((m: { id: string }) => m.id);

    // Should include his own assigned athlete
    expect(memberIds).toContain(coachMikeMemberId);

    // Should include unassigned general floor athlete
    expect(memberIds).toContain(generalFloorMemberId);

    // Should NEVER include Coach Sarah's athlete
    expect(memberIds).not.toContain(coachSarahMemberId);
  });

  it("Trainer scope: Coach Mike receives zero payment or dues figures in member list and profile", async () => {
    setTestUser("trainer1", ctx);

    // In member directory
    const listReq = new NextRequest("http://localhost:3000/api/members?limit=100");
    const listRes = await membersGET(listReq);
    const listBody = await listRes.json();
    for (const m of listBody.data) {
      expect(m.dues).toBe(0); // Strictly zeroed out for trainers
    }

    // In member profile detail
    const detailReq = new NextRequest(`http://localhost:3000/api/members/${coachMikeMemberId}`);
    const detailRes = await memberDetailGET(detailReq, { params: Promise.resolve({ id: coachMikeMemberId }) });
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json();

    expect(detailBody.data.dues).toBe(0);
    if (detailBody.data.currentMembership) {
      expect(detailBody.data.currentMembership.price).toBeUndefined();
      expect(detailBody.data.currentMembership.finalAmount).toBeUndefined();
    }
  });

  it("Trainer scope: Coach Mike requesting Coach Sarah's member profile receives 403 Forbidden", async () => {
    setTestUser("trainer1", ctx);
    const req = new NextRequest(`http://localhost:3000/api/members/${coachSarahMemberId}`);
    const res = await memberDetailGET(req, { params: Promise.resolve({ id: coachSarahMemberId }) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("Role gate: Receptionist cannot delete a member (403)", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest(`http://localhost:3000/api/members/${coachMikeMemberId}`);
    const res = await memberDetailDELETE(req, { params: Promise.resolve({ id: coachMikeMemberId }) });
    expect(res.status).toBe(403);
  });

  it("Duplicate phone check: Creating a member with existing phone returns 409 Conflict", async () => {
    setTestUser("receptionist", ctx);
    const req = new NextRequest("http://localhost:3000/api/members", {
      method: "POST",
      body: JSON.stringify({
        name: "Duplicate Athlete",
        phone: "919010000001", // Already exists
        planId: plan1Month._id.toString(),
      }),
    });
    const res = await membersPOST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("DUPLICATE_PHONE");
    expect(body.error.existingMemberId).toBeDefined();
  });

  it("Member creation on 1-Month plan atomically includes membership and admission fee invoice lines", async () => {
    setTestUser("manager", ctx);
    const uniquePhone = `91999${Math.floor(1000000 + Math.random() * 9000000)}`;

    const req = new NextRequest("http://localhost:3000/api/members", {
      method: "POST",
      body: JSON.stringify({
        name: "New Monthly Athlete",
        phone: uniquePhone,
        planId: plan1Month._id.toString(),
        firstPaymentAmount: 100000, // Partial payment of ₹1,000 (100,000 paise)
        firstPaymentModes: [{ mode: "cash", amount: 100000 }],
      }),
    });
    const res = await membersPOST(req);
    expect(res.status).toBe(201);
    const body = await res.json();

    expect(body.data.member).toBeDefined();
    expect(body.data.member.name).toBe("New Monthly Athlete");

    const invoice = await Invoice.findById(body.data.invoiceId);
    expect(invoice).toBeDefined();
    // Total should equal plan price (₹1,000) + admission fee (₹1,200) = ₹2,200 (220,000 paise)
    expect(invoice!.totalAmount).toBe(220000);
    expect(invoice!.balance).toBe(120000); // Remaining dues = ₹1,200
    expect(invoice!.items.length).toBe(2);
    expect(invoice!.items[1].description).toContain("Admission");
  });

  it("Soft deletion by Owner/Manager sets isDeleted: true and logs an immutable AuditLog entry", async () => {
    setTestUser("owner", ctx);

    // Create a temporary member to soft-delete
    const tempMember = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: "AW-TEMP",
      name: "Temporary Member",
      phone: `91988${Math.floor(1000000 + Math.random() * 9000000)}`,
      isDeleted: false,
    });

    const req = new NextRequest(`http://localhost:3000/api/members/${tempMember._id}`);
    const res = await memberDetailDELETE(req, { params: Promise.resolve({ id: tempMember._id.toString() }) });
    expect(res.status).toBe(200);

    const deleted = await Member.findById(tempMember._id);
    expect(deleted?.isDeleted).toBe(true);

    const audit = await AuditLog.findOne({
      targetType: "member",
      targetId: tempMember._id.toString(),
      action: "DELETE_MEMBER",
    });
    expect(audit).toBeDefined();
  });
});
