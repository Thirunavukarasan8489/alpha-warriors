import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { setupApiTest, setTestUser, TestContext } from "./setup";
import { GET as attGET, POST as attPOST } from "@/app/api/attendance/route";
import { DELETE as attDELETE } from "@/app/api/attendance/[id]/route";
import { GET as absentGET } from "@/app/api/attendance/absent/route";
import { Member, Attendance, Plan, Membership } from "@/models";
import { getStartOfDay, addDays } from "@/lib/dates";

describe("API /api/attendance - Check-In, Duplicate Warning, Undo, Absent & Trainer Scope", () => {
  let ctx: TestContext;
  let plan1Month: { _id: { toString(): string } };

  beforeAll(async () => {
    ctx = await setupApiTest();
    plan1Month = (await Plan.findOne({ gymId: ctx.gymA._id, name: "1 Month Plan" }))!;
  });

  it("forbids Trainer from marking attendance (403)", async () => {
    setTestUser("trainer1", ctx);
    const member = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer1._id, isDeleted: false });
    const req = new NextRequest("http://localhost:3000/api/attendance", {
      method: "POST",
      body: JSON.stringify({ memberId: member!._id.toString(), source: "manual" }),
    });
    const res = await attPOST(req);
    expect(res.status).toBe(403);
  });

  it("checks in active member, warns on duplicate check-in same day unless force=true, and supports 10-min undo", async () => {
    setTestUser("receptionist", ctx);
    const todayStart = getStartOfDay(new Date());
    const member = await Member.create({
      gymId: ctx.gymA._id,
      branchId: ctx.branchMain._id,
      memberCode: `AW-ATT-${Date.now()}`,
      name: "Checkin Test Member",
      phone: `91961${Math.floor(1000000 + Math.random() * 9000000)}`,
    });
    await Membership.create({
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

    // 1. First check-in
    const res1 = await attPOST(
      new NextRequest("http://localhost:3000/api/attendance", {
        method: "POST",
        body: JSON.stringify({ memberId: member._id.toString(), source: "manual" }),
      })
    );
    expect(res1.status).toBe(201);
    const body1 = await res1.json();
    const attId = body1.data.id;

    // 2. Duplicate check-in without force
    const res2 = await attPOST(
      new NextRequest("http://localhost:3000/api/attendance", {
        method: "POST",
        body: JSON.stringify({ memberId: member._id.toString(), source: "manual" }),
      })
    );
    expect(res2.status).toBe(200);
    const body2 = await res2.json();
    expect(body2.warning.code).toBe("ALREADY_CHECKED_IN");

    // 3. Undo within 10 minutes
    const delRes = await attDELETE(
      new NextRequest(`http://localhost:3000/api/attendance/${attId}`),
      { params: Promise.resolve({ id: attId.toString() }) }
    );
    expect(delRes.status).toBe(200);
    const exists = await Attendance.findById(attId);
    expect(exists).toBeNull();
  });

  it("returns warning on check-in for expired membership", async () => {
    setTestUser("receptionist", ctx);
    const expiredMember = await Member.findOne({ gymId: ctx.gymA._id, name: "Expired Member 1" });
    const res = await attPOST(
      new NextRequest("http://localhost:3000/api/attendance", {
        method: "POST",
        body: JSON.stringify({ memberId: expiredMember!._id.toString(), source: "qr", force: true }),
      })
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(Array.isArray(body.data.warnings)).toBe(true);
    expect(body.data.warnings.join(" ")).toMatch(/expired/i);
  });

  it("Trainer sees own + General Floor check-ins on GET /api/attendance and absent list", async () => {
    const sarahMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer2._id });
    const mikeMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: ctx.users.trainer1._id });
    const gfMember = await Member.findOne({ gymId: ctx.gymA._id, trainerId: null, name: /General Floor/ });

    // Record today's attendance for all three
    const now = new Date();
    await Attendance.create([
      { gymId: ctx.gymA._id, branchId: ctx.branchMain._id, memberId: sarahMember!._id, checkInAt: now, source: "manual" },
      { gymId: ctx.gymA._id, branchId: ctx.branchMain._id, memberId: mikeMember!._id, checkInAt: now, source: "manual" },
      { gymId: ctx.gymA._id, branchId: ctx.branchMain._id, memberId: gfMember!._id, checkInAt: now, source: "manual" },
    ]);

    setTestUser("trainer1", ctx);
    const res = await attGET(new NextRequest("http://localhost:3000/api/attendance"));
    expect(res.status).toBe(200);
    const body = await res.json();
    const checkedMemberIds = body.data.map((r: { member?: { id: string } }) => r.member?.id?.toString());
    expect(checkedMemberIds).toContain(mikeMember!._id.toString());
    expect(checkedMemberIds).toContain(gfMember!._id.toString());
    expect(checkedMemberIds).not.toContain(sarahMember!._id.toString());

    // Absent list should also include General Floor + own when missed >=7 days, never Coach Sarah's
    const absRes = await absentGET(new NextRequest("http://localhost:3000/api/attendance/absent?days=7"));
    expect(absRes.status).toBe(200);
    const absBody = await absRes.json();
    const absIds = absBody.data.map((r: { member: { id: string } }) => r.member.id.toString());
    expect(absIds).not.toContain(sarahMember!._id.toString());
  });
});
